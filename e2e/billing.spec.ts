import { createAccount, createTeam, expect, expectAccessible, test } from './fixtures';

test('upgrades a team, then cancels, without signing anyone out', async ({ page }) => {
  await createAccount(page);
  await createTeam(page);
  await page.getByRole('link', { name: 'Billing' }).click();
  await expect(page.getByRole('heading', { name: 'Free plan' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await expect(page.getByRole('heading', { name: 'Subscribe to Pro' })).toBeVisible();
  await page.getByRole('link', { name: 'Go back without paying' }).click();
  await expect(page.getByRole('heading', { name: 'Free plan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage payments' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await page.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pro plan' })).toBeVisible();
  await expect(page.getByText(/^Renews on /)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Manage payments and invoices' }).click();
  await page.getByRole('button', { name: 'Cancel subscription' }).click();
  await page.getByRole('link', { name: 'Back to the app' }).click();
  await expect(page.getByText(/^Ends on /)).toBeVisible();

  await page.getByRole('button', { name: 'Manage payments and invoices' }).click();
  await page.getByRole('button', { name: 'Don’t cancel subscription' }).click();
  await page.getByRole('button', { name: 'Pretend a payment failed' }).click();
  await page.getByRole('link', { name: 'Back to the app' }).click();
  await expect(page.getByText('The last payment failed.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pro plan' })).toBeVisible();
  await expectAccessible(page);
});

test('shows the prices to visitors', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('$12 a month per team')).toBeVisible();
  await expectAccessible(page);
});
