import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { POST as signOut } from '@/app/sign-out/route';
import { getDb } from '@/db/client';
import { sessions, users } from '@/db/schema';
import { getUser } from '@/features/auth/user';
import { sendEmailLater } from '@/lib/email';
import {
  callAuth,
  choosePassword,
  cookieFrom,
  emailTo,
  newEmail,
  password,
  signIn,
  signUp,
} from '../helpers';

let pageCookie = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie: pageCookie }) }));
vi.mock('@/lib/email', () => ({ sendEmailLater: vi.fn() }));

const session = async (cookie: string) =>
  (await callAuth('/get-session', undefined, { cookie })).json();

const pressSignOut = (headers: HeadersInit) =>
  signOut(new Request('http://localhost:3000/sign-out', { method: 'POST', headers }));

const changed = 'a-brand-new-password';

async function requestReset(email: string) {
  const sent = vi.mocked(sendEmailLater).mock.calls.length;
  await callAuth('/request-password-reset', { email, redirectTo: '/reset-password' });
  await vi.waitFor(() => expect(vi.mocked(sendEmailLater).mock.calls.length).toBeGreaterThan(sent));
  return emailTo(email, 'Reset your password');
}

const changePassword = (cookie: string, currentPassword: string, newPassword: string) =>
  callAuth(
    '/change-password',
    { currentPassword, newPassword, revokeOtherSessions: true },
    { cookie },
  );

describe('sign-up', () => {
  it('lets only the owner of the email address choose the password', async () => {
    const email = newEmail();
    const attacker = 'password-of-an-attacker';
    await callAuth('/sign-up/email', { name: 'Eve', email, password: attacker });
    expect((await callAuth('/sign-in/email', { email, password: attacker })).status).toBe(401);

    const link = await emailTo(email, 'Finish creating your account');
    expect((await choosePassword(link, password)).status).toBe(200);
    expect((await callAuth('/sign-in/email', { email, password: attacker })).status).toBe(401);
    expect((await session(await signIn(email))).user.email).toBe(email);
  });

  it('sends another link when someone signs up again before choosing a password', async () => {
    const email = newEmail();
    await callAuth('/sign-up/email', { name: 'Ada', email });
    const first = await emailTo(email, 'Finish creating your account');
    await callAuth('/sign-up/email', { name: 'Ada', email });
    await vi.waitFor(async () =>
      expect(await emailTo(email, 'Finish creating your account')).not.toBe(first),
    );
  });

  it('answers the same way when the email address is taken, and tells its owner', async () => {
    const taken = await signUp();
    const body = { name: 'Eve' };
    const attempt = async (email: string) => {
      const response = await callAuth('/sign-up/email', { ...body, email });
      const { token, user } = await response.json();
      return [response.status, token, Object.keys(user), user.id[14]];
    };
    expect(await attempt(taken)).toEqual(await attempt(newEmail()));
    await emailTo(taken, 'You already have an account');
    await signIn(taken);
  });

  it('rejects short passwords and oversized input', async () => {
    const email = newEmail();
    await callAuth('/sign-up/email', { name: 'Ada', email });
    const link = await emailTo(email, 'Finish creating your account');
    expect((await choosePassword(link, 'elevenchars')).status).toBe(400);

    const long = 'x'.repeat(10_000);
    const attempts = [
      callAuth('/sign-up/email', { name: long, email: newEmail() }),
      callAuth('/sign-in/email', { email: `${long}@example.com`, password }),
      callAuth('/sign-in/email', { email: 'not-an-email', password }),
    ];
    for (const response of await Promise.all(attempts)) expect(response.status).toBe(400);
  });
});

describe('sign-in', () => {
  it('sets a cookie that scripts cannot read', async () => {
    const email = await signUp();
    const response = await callAuth('/sign-in/email', { email, password });
    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('rejects requests from other sites', async () => {
    const email = await signUp();
    const headers = { origin: 'https://evil.example' };
    expect((await callAuth('/sign-in/email', { email, password }, { headers })).status).toBe(403);
  });

  it('limits guesses at one account, even from many addresses at once', async () => {
    const email = await signUp();
    const guesses = await Promise.all(
      Array.from({ length: 15 }, () =>
        callAuth('/sign-in/email', { email: email.toUpperCase(), password: 'wrong-password' }),
      ),
    );
    expect(guesses.filter((guess) => guess.status === 401)).toHaveLength(10);
    expect(guesses.filter((guess) => guess.status === 429)).toHaveLength(5);
    expect((await callAuth('/sign-in/email', { email, password })).status).toBe(429);
  });

  it('forgets wrong guesses after a successful sign-in', async () => {
    const email = await signUp();
    for (let round = 0; round < 2; round += 1) {
      for (let guess = 0; guess < 9; guess += 1) {
        await callAuth('/sign-in/email', { email, password: 'wrong-password' });
      }
      await signIn(email);
    }
  });

  it('limits one address, whatever client address header it sends', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await callAuth(
        '/sign-in/email',
        { email: newEmail(), password },
        {
          ip: `198.51.100.${attempt}, 203.0.113.7`,
          headers: { 'x-client-ip': `198.51.100.${attempt}` },
        },
      );
      statuses.push(response.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
  });
});

describe('password reset', () => {
  it('sets the new password, ends every session, and lifts the guess limit', async () => {
    const email = await signUp();
    const cookie = await signIn(email);
    for (let guess = 0; guess < 11; guess += 1) {
      await callAuth('/sign-in/email', { email, password: 'wrong-password' });
    }
    const link = await requestReset(email);
    expect((await choosePassword(link, changed)).status).toBe(200);
    expect(await session(cookie)).toBeNull();
    await signIn(email, changed);
  });

  it('turns off every link that was sent before', async () => {
    const email = await signUp();
    const older = await requestReset(email);
    const newer = await requestReset(email);
    expect((await choosePassword(newer, changed)).status).toBe(200);
    for (const used of [newer, older]) {
      expect((await choosePassword(used, 'password-of-an-attacker')).status).toBe(400);
    }

    const leaked = await requestReset(email);
    await changePassword(await signIn(email, changed), changed, password);
    expect((await choosePassword(leaked, 'password-of-an-attacker')).status).toBe(400);
    await signIn(email);
  });

  it('answers the same way for an unknown address, and sends nothing', async () => {
    const known = await signUp();
    const answers = [];
    for (const email of [known, newEmail()]) {
      const response = await callAuth('/request-password-reset', { email });
      answers.push([response.status, await response.json()]);
      if (email !== known) {
        const sent = vi.mocked(sendEmailLater).mock.calls.filter(([{ to }]) => to === email);
        expect(sent).toEqual([]);
      }
    }
    expect(answers[0]).toEqual(answers[1]);
  });

  it('refuses to send people to another site', async () => {
    const response = await callAuth('/request-password-reset', {
      email: await signUp(),
      redirectTo: 'https://evil.example/reset',
    });
    expect(response.status).toBe(403);
  });
});

describe('sessions', () => {
  it('ends the other sessions when the password changes', async () => {
    const email = await signUp();
    const [here, elsewhere] = [await signIn(email), await signIn(email)];
    const response = await changePassword(here, password, changed);
    expect(response.status).toBe(200);
    expect(await session(elsewhere)).toBeNull();
    expect((await session(cookieFrom(response))).user.email).toBe(email);
  });

  it('ends the session on the server at sign-out', async () => {
    const cookie = await signIn(await signUp());
    const response = await pressSignOut({ cookie, origin: 'http://localhost:3000' });
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.get('set-cookie')).toMatch(/session_token=;.*Max-Age=0/);
    expect(await session(cookie)).toBeNull();
  });

  it('can’t be ended by another site', async () => {
    const cookie = await signIn(await signUp());
    // Browsers leave the cookie out of a form that another site sends, but would obey the answer.
    const requests: HeadersInit[] = [
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { cookie },
    ];
    for (const headers of requests) {
      const response = await pressSignOut(headers);
      expect(response.status).toBe(403);
      expect(response.headers.get('set-cookie')).toBeNull();
    }
    expect(await session(cookie)).not.toBeNull();
  });

  it('are renewed by the browser check, not used up by a page', async () => {
    const email = await signUp();
    pageCookie = await signIn(email);
    const [user] = await getDb().select().from(users).where(eq(users.email, email));
    const twoDaysOld = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const own = eq(sessions.userId, user?.id ?? '');
    await getDb().update(sessions).set({ expiresAt: twoDaysOld }).where(own);

    expect((await getUser())?.email).toBe(email);
    const [afterPage] = await getDb().select().from(sessions).where(own);
    expect(afterPage?.expiresAt).toEqual(twoDaysOld);

    const check = await callAuth('/get-session', undefined, { cookie: pageCookie });
    expect(check.headers.get('set-cookie')).toMatch(/session_token=.*Max-Age=604800/);
    const [afterCheck] = await getDb().select().from(sessions).where(own);
    expect(afterCheck?.expiresAt.getTime()).toBeGreaterThan(twoDaysOld.getTime());
  });
});
