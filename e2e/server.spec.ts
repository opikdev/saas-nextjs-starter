import { spawnSync } from 'node:child_process';
import { anyFreePort } from '../scripts/postgres.ts';
import { expect, expectAccessible, test } from './fixtures';

test('sends security headers on every page', async ({ request }) => {
  for (const path of ['/', '/sign-in', '/healthz']) {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).not.toContain('unsafe-eval');
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-powered-by']).toBeUndefined();
  }
});

test('reports its health', async ({ request }) => {
  expect((await request.get('/healthz')).status()).toBe(200);
  expect((await request.get('/readyz')).status()).toBe(200);
});

test('leaves the development inbox out of production', async ({ request }) => {
  expect((await request.get('/dev/emails')).status()).toBe(404);
});

test('never lets a shared cache store a signed-in page', async ({ request }) => {
  for (const path of ['/teams', '/settings']) {
    const response = await request.get(path, {
      headers: { cookie: 'better-auth.session_token=forged' },
    });
    expect(response.headers()['cache-control']).toMatch(/private|no-store/);
    expect(await response.text()).not.toContain('Signed in as');
  }
});

test('has accessible public pages', async ({ page }) => {
  for (const path of ['/', '/sign-in', '/sign-up', '/forgot-password', '/reset-password']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  }
});

test('stops at startup when a setting is missing', async () => {
  // Next.js reads port 0 as 3000, which may be taken.
  const port = await anyFreePort();
  const { status, stderr } = spawnSync('node', ['server.js'], {
    cwd: '.next/standalone',
    env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(port) },
    encoding: 'utf8',
    timeout: 20_000,
  });
  expect(status).toBe(1);
  expect(stderr).toContain('AUTH_SECRET');
});
