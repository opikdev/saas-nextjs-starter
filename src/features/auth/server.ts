import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import * as schema from '@/db/schema';
import { appName } from '@/lib/app';
import { sendEmailLater } from '@/lib/email';
import { getEnv } from '@/lib/env';
import { later } from '@/lib/later';
import { clearSignInAttempts, countSignInAttempt } from './sign-in-limit';

export const clientIpHeader = 'x-client-ip';

const day = 60 * 60 * 24;
const maxLengths = { email: 254, name: 100, image: 2048 };

function checkLengths(body: Record<string, unknown> | undefined) {
  for (const [field, max] of Object.entries(maxLengths)) {
    const value = body?.[field];
    if (typeof value === 'string' && value.length > max) {
      throw new APIError('BAD_REQUEST', { message: `The ${field} is too long.` });
    }
  }
}

async function limitSignIn(email: unknown) {
  const parsed = z.email().safeParse(email);
  if (!parsed.success || (await countSignInAttempt(parsed.data.toLowerCase()))) return;
  throw new APIError('TOO_MANY_REQUESTS', {
    code: 'TOO_MANY_ATTEMPTS',
    message: 'Too many attempts. Wait 15 minutes, or reset your password.',
  });
}

function sendPasswordLinkLater(email: string): void {
  later('Sending a sign-up link', () =>
    getAuth().api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } }),
  );
}

// Without this, an older link that leaked could change the password again.
async function removePasswordLinks(userId: string) {
  await getDb().delete(schema.verifications).where(eq(schema.verifications.value, userId));
}

function createAuth() {
  const env = getEnv();
  return betterAuth({
    appName,
    baseURL: env.APP_URL,
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(getDb(), { provider: 'pg', usePlural: true, schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        sendEmailLater(
          user.emailVerified
            ? {
                to: user.email,
                subject: 'Reset your password',
                text: 'Use this link within one hour to choose a new password. If you did not ask for it, ignore this email.',
                action: { label: 'Reset password', url },
              }
            : {
                to: user.email,
                subject: 'Finish creating your account',
                text: `Use this link within one hour to choose a password for your ${appName} account. If you did not ask for one, ignore this email.`,
                action: { label: 'Choose a password', url },
              },
        ),
      onPasswordReset: async ({ user }) => {
        await removePasswordLinks(user.id);
        await clearSignInAttempts(user.email);
        // Opening the link proved that the address is theirs.
        await getDb()
          .update(schema.users)
          .set({ emailVerified: true })
          .where(eq(schema.users.id, user.id));
      },
      onExistingUserSignUp: async ({ user }) =>
        user.emailVerified
          ? sendEmailLater({
              to: user.email,
              subject: 'You already have an account',
              text: `Someone tried to create a ${appName} account with your email address. If it was you, sign in instead. If not, ignore this email.`,
              action: { label: 'Sign in', url: `${env.APP_URL}/sign-in` },
            })
          : sendPasswordLinkLater(user.email),
    },
    session: { expiresIn: 7 * day, updateAge: day },
    // Keeps only a hash of each emailed token, so reading the database doesn't give anyone a link.
    verification: { storeIdentifier: 'hashed' },
    rateLimit: { enabled: true, storage: 'database' },
    advanced: {
      // Better Auth skips this check in tests unless it's set.
      disableOriginCheck: false,
      // Sign-up answers with a made-up ID when the email is taken. Real IDs must look the same.
      database: { generateId: () => randomUUID() },
      ipAddress: { ipAddressHeaders: [clientIpHeader] },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            if (!user.emailVerified) sendPasswordLinkLater(user.email);
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        checkLengths(context.body);
        if (context.path === '/sign-in/email') await limitSignIn(context.body?.email);
        if (context.path === '/sign-up/email') {
          // The password is chosen from the emailed link. Whatever was sent here is replaced, so
          // nobody can set one for an address that isn't theirs.
          const password = randomBytes(32).toString('hex');
          return { context: { body: { ...context.body, password } } };
        }
      }),
      after: createAuthMiddleware(async (context) => {
        const { newSession } = context.context;
        if (!newSession) return;
        if (context.path === '/sign-in/email') await clearSignInAttempts(newSession.user.email);
        if (context.path === '/change-password') await removePasswordLinks(newSession.user.id);
      }),
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth();
  return auth;
}
