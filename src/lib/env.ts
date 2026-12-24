import 'server-only';
import { z } from 'zod';

const isLocal = (url: string) => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });

const schema = z
  .object({
    NODE_ENV: z.string().default('development'),
    APP_URL: z
      .url({ protocol: /^https?$/, abort: true })
      .refine((url) => url.startsWith('https:') || isLocal(url), 'Use https')
      .transform((url) => new URL(url).origin),
    AUTH_SECRET: z.string().min(32),
    DATABASE_URL: postgresUrl,
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).default(10),
    DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(1).default(5000),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    EMAIL_FROM: z.string().optional(),
    STRIPE_SECRET_KEY: z.string().startsWith('sk_').or(z.string().startsWith('rk_')).optional(),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
    STRIPE_API_URL: z
      .url()
      .refine(isLocal, 'Only for the pretend Stripe on this machine')
      .optional(),
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(1).default(1),
  })
  .superRefine((env, context) => {
    if (Boolean(env.STRIPE_SECRET_KEY) !== Boolean(env.STRIPE_WEBHOOK_SECRET)) {
      context.addIssue({
        code: 'custom',
        path: [env.STRIPE_SECRET_KEY ? 'STRIPE_WEBHOOK_SECRET' : 'STRIPE_SECRET_KEY'],
        message: 'Set both Stripe settings, or neither',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    for (const name of ['SMTP_URL', 'EMAIL_FROM'] as const) {
      if (env[name]) continue;
      context.addIssue({
        code: 'custom',
        path: [name],
        message: 'Required in production, because new accounts start from an emailed link',
      });
    }
  });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const set = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = schema.safeParse(set);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid settings. See .env.example.\n${problems.join('\n')}`);
  }
  return result.data;
}

let env: Env | undefined;

// Read on first use, because the build runs without settings.
export function getEnv(): Env {
  env ??= parseEnv(process.env);
  return env;
}
