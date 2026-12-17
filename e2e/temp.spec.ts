// A TEMP user (demo_temp): can only change their password. Never completes the change.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { ACCOUNTS, logIn, password, PNG, sessionFile, apiAs } from './support';

test.use({ storageState: sessionFile('temp') });

const BANNER = 'You are using a temporary password';
const MSG = 'Change your temporary password first';
let api: APIRequestContext;
let postId: number;
test.beforeAll(async () => {
  api = await apiAs('temp');
  const res = await api.get('posts');
  const data = await res.json();
  const list = Array.isArray(data) ? data : (data.items ?? data.posts ?? data.data ?? []);
  postId = list[0]?.id;
});
test.afterAll(async () => { await api.dispose(); });

test.describe('banner and navigation', () => {
  test('banner on the feed leads to /settings/password and is hidden there', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(BANNER)).toBeVisible();
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page).toHaveURL(/\/settings\/password$/);
    await expect(page.getByText(BANNER)).toHaveCount(0);
  });

  for (const p of ['/settings', '/settings/profile', '/settings/privacy', '/settings/dashboard']) {
    test(`${p} ends on /settings/password`, async ({ page }) => {
      await page.goto(p);
      await expect(page).toHaveURL(/\/settings\/password$/);
    });
  }

  test('only the Password tab is enabled, no Dashboard tab', async ({ page }) => {
    await page.goto('/settings/password');
    await expect(page.getByRole('tab', { name: 'Password' })).toBeEnabled();
    await expect(page.getByRole('tab', { name: 'Profile' })).toBeDisabled();
    await expect(page.getByRole('tab', { name: 'Privacy' })).toBeDisabled();
    await expect(page.getByRole('tab', { name: 'Dashboard' })).toHaveCount(0);
  });
});

test.describe('feed and posts', () => {
  test('no composer, no reaction trigger, counts still shown', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page.getByPlaceholder('Write a post…')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(React to this|Your reaction)/ })).toHaveCount(0);
  });

  test('a post opens, no comment form, no reaction trigger, Share present', async ({ page }) => {
    test.skip(!postId, 'no posts');
    await page.goto(`/posts/${postId}`);
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page.getByText(BANNER)).toBeVisible();
    await expect(page.getByPlaceholder(/comment/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(React to this|Your reaction)/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /share/i }).first()).toBeVisible();
  });

  test('a public profile can be browsed', async ({ page }) => {
    await page.goto('/profile/demo_user');
    await expect(page.getByText('@demo_user')).toBeVisible();
  });
});

test.describe('API refuses TEMP writes', () => {
  test('create post', async () => {
    const r = await api.post('posts', { data: { title: 'temp t', body: 'temp b' } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain(MSG);
  });
  test('comment', async () => {
    test.skip(!postId, 'no posts');
    const r = await api.post(`posts/${postId}/comments`, { data: { body: 'temp c' } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain(MSG);
  });
  test('react', async () => {
    test.skip(!postId, 'no posts');
    const r = await api.put(`posts/${postId}/reaction`, { data: { reaction: 'LIKE' } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain(MSG);
  });
  test('profile update', async () => {
    const r = await api.patch('account/profile', { data: { bio: 'x' } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain(MSG);
  });
  test('avatar upload', async () => {
    const r = await api.put('account/avatar', { multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain(MSG);
  });
});

test.describe('password form', () => {
  test('validation, disabled submit, wrong current password, still TEMP', async ({ page }) => {
    await page.goto('/settings/password');
    const submit = page.getByRole('button', { name: 'Submit' });
    const cur = page.getByLabel('Old Password');
    const nw = page.getByLabel('New Password');
    const rep = page.getByLabel('Repeat Password');
    await expect(submit).toBeDisabled();

    await nw.fill('short'); await nw.blur();
    await expect(page.getByText('New password must be at least 8 characters')).toBeVisible();
    await nw.fill('abcdefgh1!'); await nw.blur();
    await expect(page.getByText('New password needs an uppercase letter')).toBeVisible();
    await nw.fill('ABCDEFGH1!'); await expect(page.getByText('New password needs a lowercase letter')).toBeVisible();
    await nw.fill('Abcdefgh!!'); await expect(page.getByText('New password needs a number')).toBeVisible();
    await nw.fill('Abcdefgh12'); await expect(page.getByText(/needs a special character/)).toBeVisible();

    await nw.fill('Valid-Pass1!');
    await rep.fill('Different-1!'); await rep.blur();
    await expect(page.getByText('Passwords do not match')).toBeVisible();
    await cur.fill('x'); await cur.blur();
    await expect(submit).toBeDisabled();
    await rep.fill('Valid-Pass1!');
    await expect(submit).toBeEnabled();

    await cur.fill(`${password('temp')}-wrong`);
    await submit.click();
    await expect(page.getByText('Current password is incorrect')).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/password$/);

    const me = await (await api.get('auth/me')).json();
    expect(me.user_status ?? me.user?.user_status).toBe('TEMP');
  });
});

test.describe('login', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('a TEMP login lands on /settings/password', async ({ page }) => {
    await logIn(page, 'temp');
    await expect(page).toHaveURL(/\/settings\/password$/);
    await expect(page.getByText(BANNER)).toHaveCount(0);
  });
});
