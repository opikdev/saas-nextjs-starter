import {
  choosePassword,
  createAccount,
  expect,
  expectAccessible,
  field,
  linkFrom,
  newEmail,
  password,
  signIn,
  test,
} from './fixtures';

test('creates an account, signs out, and returns to the page asked for', async ({ page }) => {
  const email = await createAccount(page);
  const cookies = await page.context().cookies();
  expect(cookies.find(({ name }) => name.includes('session_token'))?.httpOnly).toBe(true);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible();

  await page.goto('/settings');
  await expect(page).toHaveURL('/sign-in?next=%2Fsettings');
  await signIn(page, email);
  await expect(page.getByText(`Signed in as Ada (${email})`)).toBeVisible();
  const renewal = page.waitForResponse((response) => response.url().endsWith('/get-session'));
  await page.reload();
  expect((await renewal).status()).toBe(200);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Open the app' })).toBeVisible();
});

test('signs out before the page’s scripts load', async ({ page, browser }) => {
  await createAccount(page);
  const storageState = await page.context().storageState();
  const context = await browser.newContext({ javaScriptEnabled: false, storageState });
  const early = await context.newPage();
  await early.goto('/settings');
  await early.getByRole('button', { name: 'Sign out' }).click();
  await expect(early).toHaveURL('/');
  await context.close();
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('never leaves the app after sign-in', async ({ page }) => {
  const email = await createAccount(page);
  await page.context().clearCookies();
  await page.goto('/sign-in?next=/.//evil.example/notes');
  await signIn(page, email);
  await expect(page.getByRole('heading', { name: 'Your teams' })).toBeVisible();
});

test('resets a forgotten password, once', async ({ page }) => {
  const email = await createAccount(page);
  await page.context().clearCookies();
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await field(page, 'Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(`If ${email} has an account`)).toBeVisible();

  const link = await linkFrom(email, 'Reset your password');
  await page.goto(link);
  await choosePassword(page, 'a-brand-new-password');
  await signIn(page, email, 'a-brand-new-password');
  await expect(page.getByRole('heading', { name: 'Your teams' })).toBeVisible();

  await page.goto(link);
  await expect(page.getByText('That link is invalid or has expired.')).toBeVisible();
});

test('changes the password from settings', async ({ page }) => {
  await createAccount(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await field(page, 'Current password').fill(password);
  await field(page, 'New password').fill('a-brand-new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.')).toBeVisible();
  await expect(field(page, 'Current password')).toHaveValue('');
});

test.describe('mistakes', () => {
  test.use({ allowedErrors: [/status of 401/] });

  test('are explained next to the field, with focus on the first one', async ({ page }) => {
    await page.goto('/sign-up');
    await field(page, 'Email').fill('not-an-email');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(field(page, 'Name')).toBeFocused();
    await expect(field(page, 'Name')).toHaveAccessibleDescription('Enter your name.');
    await expect(field(page, 'Email')).toHaveAttribute('aria-invalid', 'true');
    await expectAccessible(page);

    await page.goto('/sign-in');
    await signIn(page, newEmail());
    await expect(page.getByRole('alert').filter({ hasText: 'Invalid' })).toBeVisible();
    await expect(field(page, 'Password')).toHaveValue(password);
    await expectAccessible(page);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a form never puts the password in the address', async ({ page }) => {
    await page.goto('/sign-in');
    await signIn(page, 'ada@example.com');
    expect(page.url()).not.toContain(password);
  });
});
