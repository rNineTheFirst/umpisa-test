// What a logged-out visitor sees and can do, and logging in and out.
import { expect, test } from '@playwright/test';
import { ACCOUNTS, logIn, password } from './support';

test.describe('logged out', () => {
  test('the feed has Trending (default) and Fresh tabs, a Log in link and no composer', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('tab', { name: 'Trending' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Fresh' }).click();
    await expect(page).toHaveURL(/\?sort=newest$/);
    await expect(page.getByPlaceholder('Write a post…')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log in');
  });

  test("root's profile is private", async ({ page }) => {
    await page.goto('/profile/root');
    await expect(page.getByText('This profile is private')).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('unknown posts and profiles say not found', async ({ page }) => {
    await page.goto('/posts/99999999');
    await expect(page.getByText('Post not found')).toBeVisible();
    await page.goto('/profile/nobody_here_xyz');
    await expect(page.getByText('Profile not found')).toBeVisible();
  });

  test('Settings and editing send logged-out visitors to the feed', async ({ page }) => {
    await page.goto('/settings/profile');
    await expect(page).toHaveURL(/\/$/);
  });

  test('the theme toggle switches light and dark and is remembered', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
    await page.getByRole('button', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
  });
});

test.describe('logging in and out', () => {
  test('a wrong password shows an error and stays on the login page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill(ACCOUNTS.user.username);
    await page.getByLabel('Password', { exact: true }).fill(`${password('user')}-wrong`);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Invalid username or password')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('log in, get sent away from /login, then log out after confirming', async ({ page }) => {
    await logIn(page, 'user');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByPlaceholder('Write a post…')).toBeVisible();

    await page.goto('/login');
    await expect(page).toHaveURL(/\/$/);

    const account = page.getByRole('navigation', { name: 'Account' });
    await account.getByText('Log out').click();
    const dialog = page.getByRole('dialog', { name: 'Log out?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(account).toContainText('Log out');

    await account.getByText('Log out').click();
    await page.getByRole('dialog', { name: 'Log out?' }).getByRole('button', { name: 'Log out' }).click();
    await expect(account).toContainText('Log in');
    await expect(page.getByPlaceholder('Write a post…')).toHaveCount(0);
  });
});
