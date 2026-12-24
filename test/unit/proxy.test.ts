import { readdirSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';
import { config, proxy } from '@/proxy';

const request = (cookie?: string) =>
  new NextRequest(
    'http://localhost:3000/t/1/notes?before=2',
    cookie ? { headers: { cookie } } : {},
  );

it('sends signed-out visitors to sign-in and remembers the page', () => {
  expect(proxy(request()).headers.get('location')).toBe(
    'http://localhost:3000/sign-in?next=%2Ft%2F1%2Fnotes%3Fbefore%3D2',
  );
});

it('lets visitors with a session cookie through', () => {
  const response = proxy(request('better-auth.session_token=anything'));
  expect(response.headers.get('location')).toBeNull();
});

it('covers every folder in src/app/(app)', () => {
  const folders = readdirSync('src/app/(app)', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/${entry.name}/:path*`);
  expect([...config.matcher].sort()).toEqual(folders.sort());
});
