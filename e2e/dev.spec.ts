import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect as baseExpect, test } from '@playwright/test';

// The first visit to a page compiles it, which can take several seconds.
const expect = baseExpect.configure({ timeout: 30_000 });

test('pnpm dev starts with its own database, email inbox, and pretend Stripe, and stops cleanly', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { DATABASE_URL: _url, PORT: _port, NODE_ENV: _env, ...env } = process.env;
  const problems: string[] = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  const dev = spawn(process.execPath, ['scripts/dev.ts'], { env: env as NodeJS.ProcessEnv });
  const exited = once(dev, 'exit');
  try {
    let output = '';
    const url = await new Promise<string>((done, fail) => {
      const read = (chunk: Buffer) => {
        output += chunk;
        const address = /App ready on (http:\/\/localhost:\d+)/.exec(output)?.[1];
        if (address) done(address);
      };
      dev.stdout.on('data', read);
      dev.stderr.on('data', read);
      exited.then(() => fail(new Error(`pnpm dev exited early:\n${output}`)));
    });

    await page.goto(`${url}/sign-in`);
    // Tries again only if the click came before the page was ready for it.
    await expect(async () => {
      await page.getByLabel('Email').fill('demo@example.com');
      await page.getByLabel('Password').fill('demo-password-123');
      await Promise.all([
        page.waitForRequest('**/api/auth/sign-in/email', { timeout: 3_000 }),
        page.getByRole('button', { name: 'Sign in' }).click(),
      ]);
    }).toPass();
    await expect(page.getByRole('link', { name: 'Try editing this' })).toBeVisible();
    await page.getByRole('link', { name: 'Billing' }).click();
    // Buys nothing, because this is the developer's own data. The team may already be on Pro.
    await page
      .getByRole('button', { name: /Upgrade to Pro|Manage payments/ })
      .first()
      .click();
    await expect(page.getByText('Pretend Stripe, for development.')).toBeVisible();
    for (const path of ['/', '/sign-up', '/forgot-password', '/reset-password', '/settings']) {
      await page.goto(url + path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
    await page.goto(`${url}/dev/emails`);
    await expect(page.getByRole('heading', { name: 'Local inbox' })).toBeVisible();
    expect(problems).toEqual([]);
  } finally {
    dev.kill('SIGTERM');
  }
  expect((await exited)[0]).toBe(0);
});
