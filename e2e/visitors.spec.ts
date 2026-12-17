// More of the logged-out area: what visitors can open, the login form, the
// logged-in menu, the theme's Auto option, deep links and back after logout.
import { expect, test } from '@playwright/test';
import { ACCOUNTS, apiAs, logIn, ok, sessionFile, unique } from './support';

test.describe('logged-out visitors can open public content', () => {
  let postId: number;
  const title = unique('Visitor post');

  test.beforeAll(async () => {
    const api = await apiAs('user');
    ({ id: postId } = await ok<{ id: number }>(await api.post('posts', { data: { title, body: 'Body for visitors' } })));
    await api.dispose();
  });
  test.afterAll(async () => {
    const api = await apiAs('user');
    await api.delete(`posts/${postId}`);
    await api.dispose();
  });

  test('a public post opens, with no Edit/Delete and no write controls', async ({ page }) => {
    await page.goto(`/posts/${postId}`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByText('Body for visitors')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  });

  test('the feed card has no Edit, Delete or reaction trigger when logged out', async ({ page }) => {
    await page.goto('/?sort=newest');
    const card = page.locator('article', { hasText: title });
    await expect(card).toBeVisible();
    await expect(card.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /react/i })).toHaveCount(0);
    await card.getByRole('link', { name: title }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
  });

  test("a public profile opens and lists the user's posts", async ({ page }) => {
    await page.goto(`/profile/${ACCOUNTS.user.username}`);
    await expect(page.getByText(ACCOUNTS.user.name).first()).toBeVisible();
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText('This profile is private')).toHaveCount(0);
  });

  test('an author link in the feed opens that profile', async ({ page }) => {
    await page.goto('/?sort=newest');
    await page.locator('article', { hasText: title }).getByRole('link', { name: ACCOUNTS.user.name }).click();
    await expect(page).toHaveURL(new RegExp(`/profile/${ACCOUNTS.user.username}$`));
  });

  test('a non-numeric post id says not found', async ({ page }) => {
    await page.goto('/posts/abc');
    await expect(page.getByText('Post not found')).toBeVisible();
  });
});

test.describe('unknown addresses', () => {
  test('/xyz shows "Page not found" inside the menu layout, with a button back to the feed', async ({ page }) => {
    await page.goto('/xyz');
    await expect(page.getByText('Page not found')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toContainText('Feed');
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log in');
    await page.getByRole('button', { name: 'Back to the feed' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('tab', { name: 'Trending' })).toBeVisible();
  });

  test('a deeper unknown address also says "Page not found"', async ({ page }) => {
    await page.goto('/some/where/else');
    await expect(page.getByText('Page not found')).toBeVisible();
  });
});

test.describe('logged-out menu', () => {
  test('only Feed and Log in are reachable; Profile and Settings are hidden', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Main' })).toContainText('Feed');
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log in');
    await expect(page.getByRole('navigation', { name: 'Account' })).not.toContainText('Log out');
    await expect(page.getByRole('navigation', { name: 'Your pages' })).toBeHidden();
  });

  test('the Log in item opens the login form (which has no menu)', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Account' }).getByText('Log in').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Login' })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('every settings tab redirects a visitor to the feed', async ({ page }) => {
    for (const tab of ['privacy', 'password', 'dashboard']) {
      await page.goto(`/settings/${tab}`);
      await expect(page).toHaveURL(/\/$/);
    }
  });

  test('no TEMP banner for a logged-out visitor', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('You are using a temporary password')).toHaveCount(0);
  });
});

test.describe('the login form', () => {
  test('has Username and Password fields and a Submit button', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Username')).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
    // Nothing is filled in yet, so Submit waits.
    await expect(page.getByRole('button', { name: 'Submit' })).toBeDisabled();
  });

  test('Submit stays disabled until both fields are filled, and nothing is sent while empty', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/api/auth/login')) sent.push(r.url()); });
    await page.goto('/login');
    const submit = page.getByRole('button', { name: 'Submit' });
    await expect(submit).toBeDisabled();
    await page.getByLabel('Username').fill(ACCOUNTS.user.username);
    await expect(submit).toBeDisabled();
    await page.getByLabel('Password', { exact: true }).fill('something');
    await expect(submit).toBeEnabled();
    await page.getByLabel('Password', { exact: true }).fill('');
    await expect(submit).toBeDisabled();
    await expect(page).toHaveURL(/\/login$/);
    expect(sent).toHaveLength(0);
    await expect(page.getByText(/byte length|should not be empty/)).toHaveCount(0);
  });

  test('a field error shows only after the field is left, then follows what is typed', async ({ page }) => {
    await page.goto('/login');
    const username = page.getByLabel('Username');
    const password = page.getByLabel('Password', { exact: true });
    await expect(page.getByText('Username is required')).toHaveCount(0);
    await expect(page.getByText('Password is required')).toHaveCount(0);
    await username.focus();
    await expect(page.getByText('Username is required')).toHaveCount(0);
    await password.focus(); // leaves Username
    await expect(page.getByText('Username is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toHaveCount(0);
    await username.fill('abc');
    await expect(page.getByText('Username is required')).toHaveCount(0);
    await username.fill('');
    await expect(page.getByText('Username is required')).toBeVisible();
    await page.getByRole('heading', { name: 'Login' }).click(); // leaves Password
    await expect(page.getByText('Password is required')).toBeVisible();
  });

  test('a username with no password does not log in', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill(ACCOUNTS.user.username);
    await expect(page.getByRole('button', { name: 'Submit' })).toBeDisabled();
    await page.getByLabel('Password', { exact: true }).focus();
    await page.getByRole('heading', { name: 'Login' }).click();
    await expect(page.getByText('Password is required')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('"Back to the feed" on the login card goes to the feed', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Back to the feed' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('tab', { name: 'Trending' })).toBeVisible();
  });

  test('an unknown username gets the same error as a wrong password', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('nobody_here_xyz');
    await page.getByLabel('Password', { exact: true }).fill('whatever-123');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Invalid username or password')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the typed password is not shown as text', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Password', { exact: true }).fill('secret-value');
    await expect(page.getByText('secret-value')).toHaveCount(0);
  });
});

test.describe('theme', () => {
  test.use({ colorScheme: 'dark' });

  test('Auto follows the system scheme, and Light and Dark override it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
    await page.getByRole('button', { name: 'Auto' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
    await page.reload();
    await page.getByRole('button', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  });

  test('the theme choice stays when moving to another page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Dark' }).click();
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  });
});

test.describe('logged in as a normal user', () => {
  test.use({ storageState: sessionFile('user') });

  test('the menu has Feed, Profile, Settings and Log out, and no Log in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Main' })).toContainText('Feed');
    await expect(page.getByRole('navigation', { name: 'Your pages' })).toContainText('Profile');
    await expect(page.getByRole('navigation', { name: 'Your pages' })).toContainText('Settings');
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log out');
    await expect(page.getByRole('navigation', { name: 'Account' })).not.toContainText('Log in');
  });

  test('Profile goes to the profile of the logged-in user', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Your pages' }).getByText('Profile').click();
    await expect(page).toHaveURL(new RegExp(`/profile/${ACCOUNTS.user.username}$`));
    await expect(page.getByText(ACCOUNTS.user.name).first()).toBeVisible();
  });

  test('Settings opens the settings page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Your pages' }).getByText('Settings').click();
    await expect(page).toHaveURL(/\/settings/);
  });

  test('no TEMP banner for a normal account', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByPlaceholder('Write a post…')).toBeVisible();
    await expect(page.getByText('You are using a temporary password')).toHaveCount(0);
    await page.goto('/settings/privacy');
    await expect(page.getByText('You are using a temporary password')).toHaveCount(0);
  });

  test('a deep link survives a reload while logged in', async ({ page }) => {
    await page.goto('/settings/privacy');
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await page.reload();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log out');
  });

  test('a deep link to a profile survives a reload', async ({ page }) => {
    await page.goto(`/profile/${ACCOUNTS.user.username}`);
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/profile/${ACCOUNTS.user.username}$`));
    await expect(page.getByText(ACCOUNTS.user.name).first()).toBeVisible();
  });

  test('visiting /login while logged in goes to the feed', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveURL(/\/$/);
  });

  test('Settings is highlighted as current on a settings tab', async ({ page }) => {
    await page.goto('/settings/privacy');
    await expect(page.getByRole('navigation', { name: 'Your pages' }).getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', /.+/);
  });
});

test.describe('after logging out', () => {
  test('the back button does not bring back a logged-in page', async ({ page }) => {
    // Logs in through the form for its own session, so the shared saved ones stay valid.
    await logIn(page, 'user');
    await page.getByRole('navigation', { name: 'Your pages' }).getByText('Settings').click();
    await expect(page).toHaveURL(/\/settings/);
    await page.getByRole('navigation', { name: 'Account' }).getByText('Log out').click();
    await page.getByRole('dialog', { name: 'Log out?' }).getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log in');
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('navigation', { name: 'Account' })).toContainText('Log in');
    await expect(page.getByPlaceholder('Write a post…')).toHaveCount(0);
  });
});
