import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { expect, vi } from 'vitest';
import * as route from '@/app/api/auth/[...all]/route';
import * as emails from '@/lib/email';

export const password = 'correct-horse-battery';
export const newEmail = () => `${randomUUID()}@example.com`;

interface Options {
  method?: string;
  cookie?: string;
  ip?: string;
  headers?: Record<string, string>;
}

// Each call comes from its own address unless a test sets one, so rate limits don't collide.
export function callAuth(path: string, body?: unknown, options: Options = {}): Promise<Response> {
  const octet = () => Math.floor(Math.random() * 256);
  const request = new NextRequest(new URL(`/api/auth${path}`, 'http://localhost:3000'), {
    method: options.method ?? (body ? 'POST' : 'GET'),
    headers: {
      origin: 'http://localhost:3000',
      'x-forwarded-for': options.ip ?? `10.${octet()}.${octet()}.${octet()}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...options.headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return route.POST(request);
}

export function cookieFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

export async function emailTo(address: string, subject: string): Promise<emails.Email> {
  return vi.waitFor(() => {
    const sent = vi.mocked(emails.sendEmailLater).mock.calls.map(([email]) => email);
    const found = sent.findLast((email) => email.to === address && email.subject === subject);
    if (!found) throw new Error(`No "${subject}" email to ${address}`);
    return found;
  });
}

export function followLink(email: emails.Email): Promise<Response> {
  const url = new URL(email.action?.url ?? '');
  return callAuth(url.pathname.replace('/api/auth', '') + url.search);
}

export async function choosePassword(email: emails.Email, newPassword: string): Promise<Response> {
  const landing = await followLink(email);
  const { searchParams } = new URL(landing.headers.get('location') ?? '', 'http://localhost');
  return callAuth('/reset-password', { token: searchParams.get('token') ?? '', newPassword });
}

export async function signUp(email = newEmail()): Promise<string> {
  expect((await callAuth('/sign-up/email', { name: 'Ada', email })).status).toBe(200);
  const link = await emailTo(email, 'Finish creating your account');
  expect((await choosePassword(link, password)).status).toBe(200);
  return email;
}

export async function signIn(email: string, secret = password): Promise<string> {
  const response = await callAuth('/sign-in/email', { email, password: secret });
  expect(response.status).toBe(200);
  return cookieFrom(response);
}
