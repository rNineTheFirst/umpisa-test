// The profile page and Settings (Profile, Privacy, Password). All changes are
// made on demo_admin's own account and put back in afterAll.
import { expect, test, type Page } from '@playwright/test';
import { apiAs, ok, password, PNG, sessionFile, unique } from './support';

type Me = {
  username: string;
  f_name: string;
  m_name: string | null;
  l_name: string;
  name_format: 'FULL' | 'DEFAULT' | 'COMPACT';
  bio: string | null;
  is_private: boolean;
  has_avatar: boolean;
  has_cover: boolean;
};

let original: Me;
const postIds: number[] = [];
const run = unique('Settings run');

test.beforeAll(async () => {
  const api = await apiAs('admin');
  original = await ok<Me>(await api.get('auth/me'));
  console.log('BEFORE', JSON.stringify(original));
  await api.dispose();
});

test.afterAll(async () => {
  const api = await apiAs('admin');
  for (const id of postIds) await api.delete(`posts/${id}`);
  await api.patch('account/profile', {
    data: {
      fName: original.f_name,
      mName: original.m_name ?? '',
      lName: original.l_name,
      nameFormat: original.name_format,
      bio: original.bio ?? '',
      isPrivate: original.is_private,
    },
  });
  if (!original.has_avatar) await api.delete('account/avatar');
  if (!original.has_cover) await api.delete('account/cover');
  const after = await ok<Me>(await api.get('auth/me'));
  console.log('AFTER', JSON.stringify(after));
  await api.dispose();
});

const nav = (page: Page, name: string) => page.getByRole('navigation', { name });
const bannerH1 = (page: Page) => page.locator('header.ump-profile-banner h1');
const asAdmin = () => test.use({ storageState: sessionFile('admin') });

test.describe('profile page', () => {
  asAdmin();

  test('own empty profile: name, @username, Admin badge with tooltip, no bio, initials, empty tabs', async ({ page }) => {
    const api = await apiAs('admin');
    const posts = await ok<{ items?: unknown[] } | unknown[]>(await api.get('users/demo_admin/posts'));
    const comments = await ok<{ items?: unknown[] } | unknown[]>(await api.get('users/demo_admin/comments'));
    const reactions = await ok<{ items?: unknown[] } | unknown[]>(await api.get('users/demo_admin/reactions'));
    await api.dispose();
    const len = (v: { items?: unknown[] } | unknown[]) => (Array.isArray(v) ? v.length : (v.items?.length ?? 0));
    test.skip(len(posts) + len(comments) + len(reactions) > 0, 'demo_admin already has activity');

    await page.goto('/profile/demo_admin');
    await expect(bannerH1(page)).toHaveText('Demo Admin');
    await expect(page.getByText('@demo_admin')).toBeVisible();
    await expect(page.locator('header.ump-profile-banner [role="img"]')).toHaveText('DA');
    await page.locator('.ump-role-badge').hover();
    await expect(page.getByRole('tooltip')).toHaveText('Admin');
    await expect(page.locator('.ump-profile-banner__bio')).toHaveCount(0);
    for (const tab of ['Posts', 'Comments', 'Reactions']) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tabpanel').filter({ visible: true }).getByText('Nope, nothing is here... yet.')).toBeVisible();
    }
  });

  test('moderator and user profiles: Moderator icon with tooltip, USER has no badge', async ({ page }) => {
    await page.goto('/profile/demo_mod');
    await expect(bannerH1(page)).toHaveText('Demo Moderator');
    await page.locator('.ump-role-badge').hover();
    await expect(page.getByRole('tooltip')).toHaveText('Moderator');
    await page.goto('/profile/demo_user');
    await expect(bannerH1(page)).toHaveText('Demo User');
    await expect(page.getByText('@demo_user')).toBeVisible();
    await expect(page.locator('.ump-role-badge')).toHaveCount(0);
  });

  test('the menu: Profile opens your own profile and is highlighted on any profile; Settings under /settings', async ({ page }) => {
    await page.goto('/profile/demo_user');
    const pages = nav(page, 'Your pages');
    await expect(pages.getByRole('button', { name: /Profile/ })).toHaveAttribute('aria-current', 'page');
    await expect(pages.getByRole('button', { name: /Settings/ })).not.toHaveAttribute('aria-current', 'page');
    await pages.getByRole('button', { name: /Profile/ }).click();
    await expect(page).toHaveURL(/\/profile\/demo_admin$/);
    await expect(bannerH1(page)).toHaveText('Demo Admin');
    await pages.getByRole('button', { name: /Settings/ }).click();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(pages.getByRole('button', { name: /Settings/ })).toHaveAttribute('aria-current', 'page');
    await expect(pages.getByRole('button', { name: /Profile/ })).not.toHaveAttribute('aria-current', 'page');
    await page.goto('/settings/password');
    await expect(pages.getByRole('button', { name: /Settings/ })).toHaveAttribute('aria-current', 'page');
  });

  test('an unknown profile says not found while logged in', async ({ page }) => {
    await page.goto('/profile/nobody_here_xyz');
    await expect(page.getByText('Profile not found')).toBeVisible();
  });
});

test.describe('profile page with content', () => {
  asAdmin();
  test.use({ viewport: { width: 1280, height: 600 } });
  const titles: string[] = [];

  test.beforeAll(async () => {
    const api = await apiAs('admin');
    await api.patch('account/profile', { data: { bio: 'A bio for the scroll test. '.repeat(4).trim() } });
    for (let i = 0; i < 12; i++) {
      const title = `${run} post ${i}`;
      titles.push(title);
      const { id } = await ok<{ id: number }>(
        await api.post('posts', { data: { title, body: `Line one of post ${i}\n\nLine two\n\nLine three` } }),
      );
      postIds.push(id);
    }
    await ok(await api.post(`posts/${postIds[0]}/comments`, { data: { body: `${run} a comment` } }));
    await ok(await api.put(`posts/${postIds[1]}/reaction`, { data: { reaction: 'HEART' } }));
    await api.dispose();
  });

  test('Posts, Comments and Reactions tabs list the activity', async ({ page }) => {
    await page.goto('/profile/demo_admin');
    await expect(page.getByText(titles[11]).first()).toBeVisible();
    await page.getByRole('tab', { name: 'Comments' }).click();
    const comments = page.getByRole('tabpanel').filter({ visible: true });
    await expect(comments.getByText(`${run} a comment`)).toBeVisible();
    await expect(comments.getByRole('link', { name: titles[0] })).toBeVisible();
    await page.getByRole('tab', { name: 'Reactions' }).click();
    const reactions = page.getByRole('tabpanel').filter({ visible: true });
    await expect(reactions.getByText('Reacted to')).toBeVisible();
    await expect(reactions.getByRole('link', { name: titles[1] })).toBeVisible();
    await expect(reactions.getByRole('img', { name: 'Heart' })).toBeVisible();
  });

  test('the banner collapses on scroll and stays at the top; the tab bar sticks under it', async ({ page }) => {
    await page.goto('/profile/demo_admin');
    await expect(page.getByText(titles[11]).first()).toBeVisible();
    const banner = page.locator('header.ump-profile-banner');
    const tablist = page.getByRole('tablist', { name: 'Profile activity' });
    const before = (await banner.boundingBox())!;
    const cover = page.locator('.ump-profile-banner__cover');
    await expect(cover).toBeVisible();
    expect((await cover.boundingBox())!.height).toBeGreaterThan(100);
    await expect(page.getByText('A bio for the scroll test.')).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await expect(banner).toHaveAttribute('data-collapsing', '');
    const after = (await banner.boundingBox())!;
    expect(after.y).toBeLessThanOrEqual(1);
    expect(after.height).toBeLessThan(before.height - 100);
    await expect(banner.locator('h1')).toBeVisible();
    await expect(banner.getByRole('img', { name: 'Demo Admin' })).toBeVisible();
    expect((await cover.boundingBox())?.height ?? 0).toBeLessThanOrEqual(1);
    await expect(page.locator('.ump-profile-banner__bio').locator('xpath=..')).toHaveCSS('opacity', '0');
    expect((await page.locator('.ump-profile-banner__bio').locator('xpath=..').boundingBox())?.height ?? 0).toBeLessThanOrEqual(1);
    const tabs = (await tablist.boundingBox())!;
    expect(Math.abs(tabs.y - (after.y + after.height))).toBeLessThanOrEqual(2);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => (await banner.boundingBox())!.height).toBeGreaterThan(before.height - 2);
    await expect(page.getByText('A bio for the scroll test.')).toBeVisible();
  });
});

test.describe('settings access and tabs', () => {
  test.describe('as demo_user', () => {
    test.use({ storageState: sessionFile('user') });
    test('no Dashboard tab; /settings opens Profile; unknown and Dashboard addresses go to Profile', async ({ page }) => {
      await page.goto('/settings');
      await expect(page).toHaveURL(/\/settings\/profile$/);
      const tabs = page.getByRole('tablist', { name: 'Settings' });
      for (const t of ['Profile', 'Privacy', 'Password']) await expect(tabs.getByRole('tab', { name: t })).toBeVisible();
      await expect(tabs.getByRole('tab', { name: 'Dashboard' })).toHaveCount(0);
      await page.goto('/settings/dashboard');
      await expect(page).toHaveURL(/\/settings\/profile$/);
    });

    test('an unknown settings address (/settings/nonsense) redirects to Profile', async ({ page }) => {
      await page.goto('/settings/nonsense');
      await expect(page).toHaveURL(/\/settings\/profile$/);
      await expect(page.getByRole('tablist', { name: 'Settings' }).getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true');
    });

    test('an unknown address outside settings shows "Page not found" with the menu', async ({ page }) => {
      await page.goto('/xyz');
      await expect(page.getByText('Page not found')).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Your pages' })).toContainText('Settings');
      await page.getByRole('button', { name: 'Back to the feed' }).click();
      await expect(page).toHaveURL(/\/$/);
    });
  });

  test.describe('as demo_admin', () => {
    asAdmin();
    test('/settings opens Profile; tabs change the address; Dashboard is shown', async ({ page }) => {
      await page.goto('/settings');
      await expect(page).toHaveURL(/\/settings\/profile$/);
      const tabs = page.getByRole('tablist', { name: 'Settings' });
      await expect(tabs.getByRole('tab', { name: 'Dashboard' })).toBeVisible();
      await expect(tabs.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true');
      await tabs.getByRole('tab', { name: 'Privacy' }).click();
      await expect(page).toHaveURL(/\/settings\/privacy$/);
      await tabs.getByRole('tab', { name: 'Password' }).click();
      await expect(page).toHaveURL(/\/settings\/password$/);
      await tabs.getByRole('tab', { name: 'Dashboard' }).click();
      await expect(page).toHaveURL(/\/settings\/dashboard$/);
      await tabs.getByRole('tab', { name: 'Profile' }).click();
      await expect(page).toHaveURL(/\/settings\/profile$/);
      await page.goto('/settings/privacy');
      await expect(tabs.getByRole('tab', { name: 'Privacy' })).toHaveAttribute('aria-selected', 'true');
    });
  });
});

test.describe('Profile tab', () => {
  asAdmin();

  const first = (page: Page) => page.getByLabel(/^First name/);
  const middle = (page: Page) => page.getByLabel('Middle name');
  const last = (page: Page) => page.getByLabel(/^Last name/);
  const bio = (page: Page) => page.getByLabel('Bio');
  const format = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
  const save = (page: Page) => page.getByRole('button', { name: 'Save' });

  test('shows the current values', async ({ page }) => {
    await page.goto('/settings/profile');
    await expect(first(page)).toHaveValue(original.f_name);
    await expect(last(page)).toHaveValue(original.l_name);
    await expect(middle(page)).toHaveValue(original.m_name ?? '');
    await expect(format(page, 'Default')).toHaveAttribute('aria-pressed', 'true');
  });

  test('names and name format: preview, save, and the profile shows the new name', async ({ page }) => {
    await page.goto('/settings/profile');
    await first(page).fill('Zed');
    await middle(page).fill('Quinn');
    await last(page).fill('Tester');
    await expect(page.getByText('Shown as: Zed Tester')).toBeVisible();
    await format(page, 'Full').click();
    await expect(format(page, 'Full')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Shown as: Zed Quinn Tester')).toBeVisible();
    await format(page, 'Compact').click();
    await expect(page.getByText('Shown as: Zed T.')).toBeVisible();

    for (const [fmt, expected] of [
      ['Full', 'Zed Quinn Tester'],
      ['Default', 'Zed Tester'],
      ['Compact', 'Zed T.'],
    ] as const) {
      await format(page, fmt).click();
      await save(page).click();
      await expect(page.getByText('Profile saved')).toBeVisible();
      await page.goto('/profile/demo_admin');
      await expect(bannerH1(page)).toHaveText(expected);
      await page.goto('/settings/profile');
      await expect(first(page)).toHaveValue('Zed');
      await expect(format(page, fmt)).toHaveAttribute('aria-pressed', 'true');
    }
    // the API agrees, and the middle name is kept
    const api = await apiAs('admin');
    const me = await ok<Me>(await api.get('auth/me'));
    await api.dispose();
    expect([me.f_name, me.m_name, me.l_name, me.name_format]).toEqual(['Zed', 'Quinn', 'Tester', 'COMPACT']);

    // clearing the middle name removes it
    await middle(page).fill('');
    await format(page, 'Full').click();
    await expect(page.getByText('Shown as: Zed Tester')).toBeVisible();
    await save(page).click();
    await expect(page.getByText('Profile saved')).toBeVisible();
    await page.goto('/profile/demo_admin');
    await expect(bannerH1(page)).toHaveText('Zed Tester');
  });

  test('a blank (or spaces-only) first or last name disables Save, with the error shown after leaving the field', async ({ page }) => {
    await page.goto('/settings/profile');
    await expect(save(page)).toBeEnabled();
    await first(page).fill('');
    await expect(page.getByText('First name is required')).toHaveCount(0); // not left yet
    await middle(page).focus();
    await expect(page.getByText('First name is required')).toBeVisible();
    await expect(save(page)).toBeDisabled();
    await first(page).fill('   ');
    await expect(page.getByText('First name is required')).toBeVisible();
    await expect(save(page)).toBeDisabled();
    await first(page).fill('Demo');
    await expect(page.getByText('First name is required')).toHaveCount(0);
    await expect(save(page)).toBeEnabled();
    await last(page).fill('  ');
    await middle(page).focus();
    await expect(page.getByText('Last name is required')).toBeVisible();
    await expect(save(page)).toBeDisabled();
    await expect(page.getByText('Profile saved')).toHaveCount(0);
    const api = await apiAs('admin');
    const me = await ok<Me>(await api.get('auth/me'));
    await api.dispose();
    expect(me.l_name.trim()).not.toBe('');
    expect(me.f_name.trim()).not.toBe('');
  });

  test('a too long first name or bio is flagged after leaving the field', async ({ page }) => {
    await page.goto('/settings/profile');
    await first(page).evaluate((el: HTMLInputElement) => el.removeAttribute('maxlength'));
    await first(page).fill('n'.repeat(101));
    await middle(page).focus();
    await expect(page.getByText('First name must be 100 characters or fewer')).toBeVisible();
    await expect(save(page)).toBeDisabled();
  });

  test('the bio counts to 160, stops at 160, saves, and shows on the profile', async ({ page }) => {
    // An earlier describe sets a bio for its scroll test: start from an empty one.
    const setup = await apiAs('admin');
    await ok(await setup.patch('account/profile', { data: { bio: '' } }));
    await setup.dispose();
    await page.goto('/settings/profile');
    await expect(page.getByText('0/160')).toBeVisible();
    await bio(page).pressSequentially('x'.repeat(170));
    await expect(bio(page)).toHaveValue('x'.repeat(160));
    await expect(page.getByText('160/160')).toBeVisible();
    await bio(page).fill('Hello bio 123');
    await expect(page.getByText('13/160')).toBeVisible();
    await save(page).click();
    await expect(page.getByText('Profile saved')).toBeVisible();
    await page.goto('/profile/demo_admin');
    await expect(page.getByText('Hello bio 123')).toBeVisible();
    await page.goto('/settings/profile');
    await bio(page).fill('');
    await save(page).click();
    await expect(page.getByText('Profile saved')).toBeVisible();
    await page.goto('/profile/demo_admin');
    await expect(page.locator('.ump-profile-banner__bio')).toHaveCount(0);
  });

  test('the API refuses a bio over 160 characters', async () => {
    const api = await apiAs('admin');
    const res = await api.patch('account/profile', { data: { bio: 'y'.repeat(161) } });
    expect(res.status()).toBe(400);
    await api.dispose();
  });

  test('avatar: upload by clicking it, shown on the profile, then Remove avatar', async ({ page }) => {
    await page.goto('/settings/profile');
    await expect(page.getByRole('button', { name: 'Remove avatar' })).toHaveCount(0);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Change avatar' }).click();
    await (await chooser).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('button', { name: 'Remove avatar' })).toBeVisible();
    await expect(page.locator('.ump-profile-settings__avatar img')).toBeVisible();
    await page.goto('/profile/demo_admin');
    const img = page.locator('header.ump-profile-banner img[src*="/avatar"]');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1);

    await page.goto('/settings/profile');
    await page.getByRole('button', { name: 'Remove avatar' }).click();
    await expect(page.getByRole('button', { name: 'Remove avatar' })).toHaveCount(0);
    await expect(page.locator('.ump-profile-settings__avatar [role="img"]')).toBeVisible();
    await page.goto('/profile/demo_admin');
    await expect(page.locator('header.ump-profile-banner img[src*="/avatar"]')).toHaveCount(0);
    await expect(page.locator('header.ump-profile-banner [role="img"]')).toBeVisible();
  });

  test('cover: upload by clicking it, shown on the profile, then Remove cover', async ({ page }) => {
    await page.goto('/settings/profile');
    await expect(page.getByText('Click to add a cover image')).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Change cover image' }).click();
    await (await chooser).setFiles({ name: 'c.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('button', { name: 'Remove cover' })).toBeVisible();
    await expect(page.locator('.ump-profile-settings__cover img')).toBeVisible();
    await page.goto('/profile/demo_admin');
    const img = page.locator('.ump-profile-banner__cover img');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1);

    await page.goto('/settings/profile');
    await page.getByRole('button', { name: 'Remove cover' }).click();
    await expect(page.getByRole('button', { name: 'Remove cover' })).toHaveCount(0);
    await expect(page.getByText('Click to add a cover image')).toBeVisible();
    await page.goto('/profile/demo_admin');
    await expect(page.locator('.ump-profile-banner__cover img')).toHaveCount(0);
  });

  test('a non-image file is refused with an error, for avatar and cover', async ({ page }) => {
    await page.goto('/settings/profile');
    for (const [button, file] of [
      ['Change avatar', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not an image') }],
      ['Change cover image', { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('this is text, not a png') }],
    ] as const) {
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: button }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByText('The image must be PNG, JPEG, WebP or GIF')).toBeVisible();
      await page.getByRole('button', { name: /dismiss|close/i }).first().click().catch(() => {});
    }
    await expect(page.getByRole('button', { name: 'Remove avatar' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove cover' })).toHaveCount(0);
  });

  test('an image over 10 MB is refused with an error', async ({ page }) => {
    await page.goto('/settings/profile');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Change avatar' }).click();
    await (await chooser).setFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024 + 1)]) });
    await expect(page.getByText('The image must be 10 MB or smaller')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove avatar' })).toHaveCount(0);
  });
});

test.describe('Privacy tab', () => {
  asAdmin();
  const title = unique('Private test post');
  let postId: number;

  test.beforeAll(async () => {
    const api = await apiAs('admin');
    ({ id: postId } = await ok<{ id: number }>(await api.post('posts', { data: { title, body: 'private test body' } })));
    postIds.push(postId);
    await api.dispose();
  });

  test('Private on: logged-out visitors see "This profile is private" and none of the posts; off again restores it', async ({ page, browser }) => {
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const anon = await visitor.newPage();
    try {
      // public first
      await anon.goto('/profile/demo_admin');
      await expect(anon.locator('header.ump-profile-banner h1')).toBeVisible();
      await anon.goto('/?sort=newest');
      await expect(anon.getByText(title).first()).toBeVisible();

      await page.goto('/settings/privacy');
      const sw = page.getByLabel('Private profile');
      await expect(sw).not.toBeChecked();
      await sw.check({ force: true });
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText('Settings saved')).toBeVisible();

      await anon.goto('/profile/demo_admin');
      await expect(anon.getByText('This profile is private')).toBeVisible();
      await expect(anon.getByText('Log in to see it')).toBeVisible();
      await anon.goto('/?sort=newest');
      await expect(anon.getByRole('tab', { name: 'Fresh' })).toBeVisible();
      await anon.waitForLoadState('networkidle');
      await expect(anon.getByText(title)).toHaveCount(0);
      const direct = await visitor.request.get(`http://localhost:3001/api/posts/${postId}`);
      expect([401, 403, 404]).toContain(direct.status());

      // still visible to the owner, and the switch stays on after a reload
      await page.goto('/profile/demo_admin');
      await expect(bannerH1(page)).toBeVisible();
      await page.goto('/settings/privacy');
      await expect(page.getByLabel('Private profile')).toBeChecked();

      await page.getByLabel('Private profile').uncheck({ force: true });
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText('Settings saved')).toBeVisible();
      await anon.goto('/profile/demo_admin');
      await expect(anon.locator('header.ump-profile-banner h1')).toBeVisible();
      await anon.goto('/?sort=newest');
      await expect(anon.getByText(title).first()).toBeVisible();
    } finally {
      await visitor.close();
    }
  });

  test("the switch is enabled for a normal account (root's would be locked: not testable without logging in as root)", async ({ page }) => {
    await page.goto('/settings/privacy');
    await expect(page.getByLabel('Private profile')).toBeEnabled();
    await expect(page.getByText('The root account is always private')).toHaveCount(0);
  });
});

test.describe('Password tab (error paths only)', () => {
  asAdmin();
  // A new password that meets the rule, so the tests can reach the API's own errors.
  const GOOD = 'New-password1!';
  const submit = (page: Page) => page.getByRole('button', { name: 'Submit' });
  const fill = async (page: Page, current: string, next: string, repeat: string) => {
    await page.goto('/settings/password');
    await page.getByLabel('Old Password').fill(current);
    await page.getByLabel('New Password').fill(next);
    await page.getByLabel('Repeat Password').fill(repeat);
  };
  const stillLoggedIn = async (page: Page) => {
    await expect(page).toHaveURL(/\/settings\/password$/);
    const api = await apiAs('admin');
    expect((await api.get('auth/me')).status()).toBe(200);
    await api.dispose();
  };

  test('repeat password mismatch: "Passwords do not match" and Submit is disabled', async ({ page }) => {
    await fill(page, 'whatever-old-1', GOOD, `${GOOD}x`);
    await page.getByLabel('Old Password').focus(); // leaves Repeat
    await expect(page.getByText('Passwords do not match')).toBeVisible();
    await expect(submit(page)).toBeDisabled();
    await stillLoggedIn(page);
  });

  test("a wrong current password shows the API's error", async ({ page }) => {
    await fill(page, 'definitely-wrong-pass', GOOD, GOOD);
    await expect(submit(page)).toBeEnabled();
    await submit(page).click();
    await expect(page.getByText('Current password is incorrect')).toBeVisible();
    await stillLoggedIn(page);
  });

  test('the new password rule: each missing part has its own message and keeps Submit disabled', async ({ page }) => {
    await page.goto('/settings/password');
    await page.getByLabel('Old Password').fill('whatever-old-1');
    const next = page.getByLabel('New Password');
    await next.fill('Ab1!');
    await page.getByLabel('Repeat Password').focus(); // leaves New Password
    const cases: [string, string][] = [
      ['Ab1!', 'New password must be at least 8 characters'],
      ['ABCDEFG1!', 'New password needs a lowercase letter'],
      ['abcdefg1!', 'New password needs an uppercase letter'],
      ['Abcdefgh!', 'New password needs a number'],
      ['Abcdefg1', 'New password needs a special character (not a letter or a number)'],
    ];
    for (const [value, message] of cases) {
      await next.fill(value);
      await expect(page.getByText(message)).toBeVisible();
      await page.getByLabel('Repeat Password').fill(value);
      await expect(submit(page)).toBeDisabled();
    }
    await next.fill(GOOD);
    await page.getByLabel('Repeat Password').fill(GOOD);
    await expect(page.getByText(/^New password (must|needs)/)).toHaveCount(0);
    await expect(submit(page)).toBeEnabled();
    await stillLoggedIn(page);
  });

  test('errors show only after a field is left; empty fields keep Submit disabled', async ({ page }) => {
    await page.goto('/settings/password');
    await expect(submit(page)).toBeDisabled();
    await expect(page.getByText('Old password is required')).toHaveCount(0);
    await page.getByLabel('Old Password').focus();
    await page.getByLabel('New Password').focus(); // leaves Old Password
    await expect(page.getByText('Old password is required')).toBeVisible();
    await expect(page.getByText('New password is required')).toHaveCount(0);
    await page.getByLabel('Repeat Password').focus(); // leaves New Password
    await expect(page.getByText('New password is required')).toBeVisible();
    await expect(submit(page)).toBeDisabled();
    await stillLoggedIn(page);
  });

  test('a new password equal to the current one is refused', async ({ page }) => {
    // The account's own password may not meet the new rule, so the form stops it first.
    const current = password('admin');
    await fill(page, current, current, current);
    const meetsRule = current.length >= 8 && /\p{Ll}/u.test(current) && /\p{Lu}/u.test(current) && /\p{N}/u.test(current) && /[^\p{L}\p{N}]/u.test(current);
    if (meetsRule) {
      await submit(page).click();
      await expect(page.getByText('New password must be different from the current password')).toBeVisible();
    } else {
      await expect(submit(page)).toBeDisabled();
      const api = await apiAs('admin');
      const res = await api.patch('account/password', { data: { currentPassword: current, newPassword: current } });
      expect(res.status()).toBe(400);
      await api.dispose();
    }
    await stillLoggedIn(page);
  });

  test('the API enforces the new-password rule too', async () => {
    const api = await apiAs('admin');
    const res = await api.patch('account/password', { data: { currentPassword: 'definitely-wrong-pass', newPassword: 'alllowercase1!' } });
    expect(res.status()).toBe(400);
    await api.dispose();
  });
});
