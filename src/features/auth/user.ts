import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './server';
import { clearSignInAttempts, countSignInAttempt } from './sign-in-limit';

export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

// Checks the session in the database once per request. Returns only what pages may show.
export const getUser = cache(async (): Promise<User | null> => {
  // First, because it stops the build from running the rest without settings.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
    // KeepSignedIn renews it instead. A page would move the date in the database but not the cookie.
    query: { disableRefresh: true },
  });
  if (!session) return null;
  const { id, name, email, emailVerified } = session.user;
  return { id, name, email, emailVerified };
});

export async function requireUser(): Promise<User> {
  return (await getUser()) ?? redirect('/sign-in');
}

// For changes that can't be undone. Counts towards the same limit as signing in.
export async function checkPassword(
  email: string,
  password: string,
): Promise<'correct' | 'wrong-password' | 'too-many'> {
  if (!(await countSignInAttempt(email))) return 'too-many';
  const correct = await getAuth()
    .api.verifyPassword({ body: { password }, headers: await headers() })
    .then(({ status }) => status)
    .catch(() => false);
  if (!correct) return 'wrong-password';
  await clearSignInAttempts(email);
  return 'correct';
}
