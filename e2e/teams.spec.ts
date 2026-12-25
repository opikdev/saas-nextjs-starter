import {
  createAccount,
  createTeam,
  expect,
  expectAccessible,
  field,
  linkFrom,
  newEmail,
  password,
  test,
} from './fixtures';

test('invites someone, who joins and then leaves', async ({ page, browser }) => {
  await createAccount(page);
  await expect(field(page, 'Team name')).toHaveValue('Ada’s team');
  await expectAccessible(page);
  const team = await createTeam(page);
  await field(page, 'Title').fill('For the team');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByRole('link', { name: 'For the team' })).toBeVisible();

  await page.getByRole('link', { name: 'Members' }).click();
  const invited = newEmail();
  await field(page, 'Email').fill(invited);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText(`Invitation sent to ${invited}.`)).toBeVisible();
  await expect(page.getByText(`${invited} · Invited`)).toBeVisible();
  await expectAccessible(page);
  expect(await linkFrom(invited, 'Join a team on Notes')).toMatch(/\/teams$/);

  const context = await browser.newContext();
  const other = await context.newPage();
  await createAccount(other, invited);
  await expectAccessible(other);
  await other.getByRole('button', { name: 'Join Ada’s team' }).click();
  await expect(other.getByRole('link', { name: 'For the team' })).toBeVisible();
  await other.getByRole('link', { name: 'Billing' }).click();
  await expect(other.getByText('Only an owner can change the plan.')).toBeVisible();
  await other.getByRole('link', { name: 'Members' }).click();
  await expect(other.getByRole('button', { name: 'Remove Ada' })).toHaveCount(0);
  await other.getByRole('button', { name: 'Leave team' }).click();
  await other.getByRole('alertdialog').getByRole('button', { name: 'Leave team' }).click();
  await expect(other.getByRole('heading', { name: 'Your teams' })).toBeVisible();
  await other.goto(`${team}/notes`);
  await expect(other.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await context.close();

  await page.getByRole('button', { name: 'Leave team' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Leave team' }).click();
  await expect(dialog.getByText('A team needs an owner.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Delete team' }).click();
  await dialog.getByRole('button', { name: 'Delete team' }).click();
  await expect(page.getByRole('heading', { name: 'Your teams' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ada’s team' })).toHaveCount(0);
});

test('deletes an account', async ({ page }) => {
  await createAccount(page);
  await createTeam(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await field(page, 'Password to confirm').fill('wrong-password');
  await page.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByText('That password is wrong.')).toBeVisible();
  await expect(field(page, 'Password to confirm')).toBeFocused();
  await expectAccessible(page);
  await field(page, 'Password to confirm').fill(password);
  await page.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible();
  await page.goto('/teams');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
