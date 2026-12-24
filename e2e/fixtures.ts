import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

export { expect };
export const password = 'correct-horse-battery';
export const newEmail = () => `${randomUUID()}@example.com`;

// Each test looks like a different visitor, so the sign-in rate limit doesn't mix them up.
// Also fails any test whose page logs an error, such as a blocked script or a hydration mismatch.
export const test = base.extend<{ allowedErrors: RegExp[] }>({
  allowedErrors: [[], { option: true }],
  baseURL: async ({ browserName: _ }, use) => use(process.env.E2E_URL),
  extraHTTPHeaders: async ({ browserName: _ }, use) => {
    const octet = () => Math.floor(Math.random() * 256);
    await use({ 'x-forwarded-for': `10.${octet()}.${octet()}.${octet()}` });
  },
  page: async ({ page, allowedErrors }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await use(page);
    expect(errors.filter((text) => !allowedErrors.some((allowed) => allowed.test(text)))).toEqual(
      [],
    );
  },
});

// Next.js keeps the pages you came from in the document, hidden. This finds the visible field.
// After a click that opens another page, first expect something only the new page has, because the
// old one stays visible until then.
export const field = (page: Page, label: string) =>
  page.getByLabel(label).filter({ visible: true });

export async function linkFrom(address: string, subject: string): Promise<string> {
  const folder = process.env.E2E_MAIL ?? '';
  let link = '';
  await expect(async () => {
    for (const file of await readdir(folder)) {
      const raw = await readFile(join(folder, file), 'utf8');
      if (!raw.includes(`To: ${address}`) || !raw.includes(`Subject: ${subject}`)) continue;
      const text = raw
        .replace(/=\r?\n/g, '')
        .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
      link = /https?:\/\/[^\s"<]+/.exec(text)?.[0] ?? '';
    }
    expect(link).not.toBe('');
  }).toPass({ timeout: 10_000 });
  return link;
}

export async function signIn(page: Page, email: string, secret = password) {
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(secret);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function choosePassword(page: Page, secret: string) {
  await field(page, 'Password').fill(secret);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Password saved. Sign in with it.')).toBeVisible();
}

export async function createAccount(page: Page, email = newEmail()): Promise<string> {
  await page.goto('/sign-up');
  await field(page, 'Name').fill('Ada');
  await field(page, 'Email').fill(email);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`We sent a link to ${email}`)).toBeVisible();
  await page.goto(await linkFrom(email, 'Finish creating your account'));
  await choosePassword(page, password);
  await signIn(page, email);
  await expect(page.getByRole('heading', { name: 'Your teams' })).toBeVisible();
  return email;
}

export async function createTeam(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByRole('heading', { name: 'Notes', exact: true })).toBeVisible();
  return new URL(page.url()).pathname.replace('/notes', '');
}

export async function expectAccessible(page: Page) {
  // Next.js briefly removes the title while it refreshes a page after a save.
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
}
