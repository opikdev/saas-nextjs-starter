import { createAccount, createTeam, expect, expectAccessible, field, test } from './fixtures';

test('adds, edits, and deletes a note', async ({ page }) => {
  await createAccount(page);
  await createTeam(page);
  await expect(page.getByText('Your team has no notes yet.')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(field(page, 'Title')).toHaveAccessibleDescription('Give the note a title.');

  await field(page, 'Title').fill('Shopping');
  await field(page, 'Note').fill('<b>Milk</b>');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Note added.')).toBeVisible();
  await expect(field(page, 'Title')).toHaveValue('');
  await expect(page.getByText('<b>Milk</b>')).toBeVisible();

  await page.getByRole('link', { name: 'Shopping' }).click();
  await expect(field(page, 'Title')).toHaveValue('Shopping');
  await field(page, 'Title').fill('Groceries');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await expect(field(page, 'Title')).toHaveValue('Groceries');
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(
    '“Groceries” will be deleted for good.',
  );
  await expectAccessible(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByText('Your team has no notes yet.')).toBeVisible();
  await expect(page.getByText('Note added.')).toBeHidden();
});

test('hides a note from everyone else', async ({ page, browser }) => {
  await createAccount(page);
  await createTeam(page);
  await field(page, 'Title').fill('Private');
  await page.getByRole('button', { name: 'Add note' }).click();
  const link = await page.getByRole('link', { name: 'Private' }).getAttribute('href');

  const other = await browser.newPage();
  await createAccount(other);
  await other.goto(link ?? '');
  await expect(other.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(other.getByText('Private')).toHaveCount(0);
  await other.close();
});
