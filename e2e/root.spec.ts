// The ROOT account: always private, dashboard powers, sees every audit entry, deletes anyone's content.
// Read-only toward root's own settings; role changes are only attempted where the API must refuse.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiAs, ok, sessionFile, unique } from './support';

test.use({ storageState: sessionFile('root') });

let root: APIRequestContext;
let admin: APIRequestContext;
let user: APIRequestContext;
let before: Record<string, unknown>;
const adminPosts: number[] = [];
const userPosts: number[] = [];

const meFields = (m: any) => ({
  id: m.id, username: m.username, role: m.role, is_private: m.is_private, user_status: m.user_status,
  name: m.name ?? m.displayName, first_name: m.first_name, last_name: m.last_name, bio: m.bio,
  has_avatar: m.has_avatar, has_cover: m.has_cover, name_format: m.name_format,
});

test.beforeAll(async () => {
  root = await apiAs('root');
  admin = await apiAs('admin');
  user = await apiAs('user');
  before = meFields(await ok(await root.get('auth/me')));
});
test.afterAll(async () => {
  for (const id of adminPosts) await admin.delete(`posts/${id}`).catch(() => undefined);
  for (const id of userPosts) await user.delete(`posts/${id}`).catch(() => undefined);
  const after = meFields(await ok(await root.get('auth/me')));
  console.log('ROOT-ME before', JSON.stringify(before));
  console.log('ROOT-ME after ', JSON.stringify(after));
  expect(after).toEqual(before);
  await root.dispose(); await admin.dispose(); await user.dispose();
});

test.describe('private by design', () => {
  test('root is private and its role is ROOT', async () => {
    expect(before.username).toBe('root');
    expect(before.role).toBe('ROOT');
    expect(before.is_private).toBeTruthy();
  });

  test('the API refuses making root public and it stays private', async () => {
    const r = await root.patch('account/profile', { data: { isPrivate: false } });
    expect(r.status()).toBe(403);
    expect(await r.text()).toContain('The root account is always private');
    const me = await ok<any>(await root.get('auth/me'));
    expect(me.is_private).toBeTruthy();
    const profile = await ok<any>(await root.get('users/root'));
    expect(profile.isPrivate).toBe(true);
  });

  test('Settings -> Privacy shows the switch on and disabled with the note', async ({ page }) => {
    await page.goto('/settings/privacy');
    const sw = page.getByLabel('Private profile');
    await expect(sw).toBeChecked();
    await expect(sw).toBeDisabled();
    await expect(page.getByText('The root account is always private')).toBeVisible();
  });

  test('root sees its own profile when logged in', async ({ page }) => {
    await page.goto('/profile/root');
    await expect(page.getByText('This profile is private')).toHaveCount(0);
    await expect(page.getByText('root').first()).toBeVisible();
  });
});

test.describe('logged out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('root profile is private', async ({ page }) => {
    await page.goto('/profile/root');
    await expect(page.getByText('This profile is private')).toBeVisible();
  });

  test("root's post 1 is private with a Log in button", async ({ page }) => {
    await page.goto('/posts/1');
    await expect(page.getByText('This post is private')).toBeVisible();
    await expect(page.getByRole('main').getByRole('button', { name: 'Log in' })).toBeVisible();
  });

  test("the API hides root's profile and post from visitors (401)", async ({ request }) => {
    expect((await request.get('http://localhost:3001/api/users/root')).status()).toBe(401);
    const post = await request.get('http://localhost:3001/api/posts/1');
    expect([401, 403]).toContain(post.status());
  });

  test("root's posts are not in the logged-out feed", async ({ request }) => {
    const mine = await ok<any>(await root.get('posts?sort=newest'));
    const rootPosts = (mine.items ?? mine).filter((p: any) => p.author?.username === 'root' || p.username === 'root');
    const anon = await request.get('http://localhost:3001/api/posts?sort=newest');
    const body = await ok<any>(anon);
    const ids = new Set((body.items ?? body).map((p: any) => p.id));
    for (const p of rootPosts) expect(ids.has(p.id)).toBe(false);
  });
});

test.describe('feed as root', () => {
  test("root's own posts are in the logged-in feed, and not in the logged-out one", async ({ playwright }) => {
    const request = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
    const rootIds = async (client: { get: (u: string) => Promise<any> }, base: string) => {
      const found: number[] = [];
      for (let offset = 0; offset < 2000; offset += 20) {
        const feed = await ok<any>(await client.get(`${base}posts?sort=newest&offset=${offset}`));
        if (!feed.items.length) break;
        for (const p of feed.items) if (p.author.username === 'root') found.push(p.id);
      }
      return found;
    };
    const asUser = await rootIds(user, '');
    expect(asUser.length, "root's posts in a logged-in user's feed").toBeGreaterThan(0);
    const anon = await rootIds({ get: (u) => request.get(`http://localhost:3001/api/${u}`) }, '');
    await request.dispose();
    expect(anon).toEqual([]);
  });

  test("a logged-in user can open root's post 1", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: sessionFile('user') });
    const page = await ctx.newPage();
    await page.goto('http://localhost:3000/posts/1');
    await expect(page.getByText('This post is private')).toHaveCount(0);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await ctx.close();
  });
});

test.describe('Dashboard -> Users as root', () => {
  test('rows: root not editable, admin editable with USER/MODERATOR/ADMIN, no ROOT offered', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    const table = page.getByRole('table');
    const row = (n: string) => table.getByRole('row').filter({ hasText: n });
    await expect(row('demo_user')).toBeVisible();
    await expect(row('root').getByRole('combobox')).toHaveCount(0);
    await expect(row('root')).toContainText('ROOT');
    const sel = page.getByLabel('Role of demo_admin');
    await expect(sel).toHaveValue('ADMIN');
    expect((await sel.locator('option').allTextContents()).map((s) => s.trim()).sort()).toEqual(['ADMIN', 'MODERATOR', 'USER']);
    const sel2 = page.getByLabel('Role of demo_user');
    expect((await sel2.locator('option').allTextContents()).map((s) => s.trim()).sort()).toEqual(['ADMIN', 'MODERATOR', 'USER']);
    await expect(row('demo_admin').getByRole('button', { name: 'Save' })).toBeDisabled();
    // picking another role (without saving) enables Save
    await sel2.selectOption('MODERATOR');
    await expect(row('demo_user').getByRole('button', { name: 'Save' })).toBeEnabled();
    await sel2.selectOption('USER');
    await expect(row('demo_user').getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('the API refuses ROOT as a role, root as target and own role; changes nothing', async () => {
    const users = await ok<{ items: { id: number; username: string; role: string }[] }>(await root.get('users?pageSize=50'));
    const find = (n: string) => users.items.find((u) => u.username === n)!;
    expect((await root.patch(`users/${find('demo_user').id}/role`, { data: { role: 'ROOT' } })).status()).toBeGreaterThanOrEqual(400);
    expect((await root.patch(`users/${find('demo_admin').id}/role`, { data: { role: 'ROOT' } })).status()).toBeGreaterThanOrEqual(400);
    expect((await root.patch(`users/${find('root').id}/role`, { data: { role: 'USER' } })).status()).toBe(403);
    expect((await root.patch(`users/${find('root').id}/role`, { data: { role: 'ADMIN' } })).status()).toBe(403);
    // no-op role change: refused, nothing changes
    expect((await root.patch(`users/${find('demo_user').id}/role`, { data: { role: 'USER' } })).status()).toBe(400);
    const again = await ok<{ items: { username: string; role: string }[] }>(await root.get('users?pageSize=50'));
    expect(again.items.find((u) => u.username === 'root')!.role).toBe('ROOT');
    expect(again.items.find((u) => u.username === 'demo_admin')!.role).toBe('ADMIN');
  });
});

test.describe('Audit logs as root', () => {
  test('root sees entries of every role, including ROOT and failed logins', async () => {
    const all = await ok<{ items: { actorRole: string | null; action: string; actor: string | null }[]; total: number }>(await root.get('audit-logs?pageSize=50'));
    expect(all.total).toBeGreaterThan(0);
    const failed = await ok<{ items: { action: string; actor: string | null }[]; total: number }>(await root.get('audit-logs?action=auth.login_failed&pageSize=50'));
    expect(failed.total, 'failed logins visible to root').toBeGreaterThan(0);
    const rootActions = await ok<{ items: { actorRole: string }[]; total: number }>(await root.get('audit-logs?actor=root&pageSize=50'));
    expect(rootActions.total, 'ROOT-role entries visible').toBeGreaterThan(0);
    expect(rootActions.items.some((i) => i.actorRole === 'ROOT')).toBe(true);
    for (const role of ['USER', 'ADMIN']) {
      const r = await ok<{ items: { actorRole: string }[] }>(await root.get(`audit-logs?actor=demo_${role.toLowerCase()}&pageSize=50`));
      expect(r.items.some((i) => i.actorRole === role), `${role} entries`).toBe(true);
    }
  });

  test('the Audit logs page lists them and filters by action', async ({ page }) => {
    await page.goto('/settings/dashboard/audit-logs');
    const table = page.getByRole('table');
    await expect(table.getByRole('row').nth(1)).toBeVisible();
    await expect(table).toContainText('ROOT');
    await page.getByLabel('Action').selectOption('auth.login_failed');
    await expect(table.getByRole('cell', { name: 'auth.login_failed' }).first()).toBeVisible();
    await expect(table.getByRole('cell', { name: 'auth.login', exact: true })).toHaveCount(0);
  });
});

test.describe("root deletes anyone's content", () => {
  test('Delete is offered on and works for admin\'s post, comment and reaction', async ({ page }) => {
    const title = unique('Root-del post');
    const { id } = await ok<{ id: number }>(await admin.post('posts', { data: { title, body: 'by admin' } }));
    adminPosts.push(id);
    const cbody = unique('admin comment');
    const comment = await ok<{ id: number }>(await admin.post(`posts/${id}/comments`, { data: { body: cbody } }));
    await ok(await admin.put(`posts/${id}/reaction`, { data: { reaction: 'LIKE' } }));

    const detail = await ok<any>(await root.get(`posts/${id}`));
    expect(detail.canDelete).toBe(true);

    await page.goto(`/posts/${id}`);
    // reaction removal via the reactors list
    await page.getByRole('button', { name: /reactions\. Show/ }).click();
    const reactors = page.getByRole('dialog', { name: 'Reactions' });
    await expect(reactors).toContainText('@demo_admin');
    await expect(reactors.getByRole('button', { name: 'Delete' })).toBeVisible();
    await reactors.getByRole('button', { name: 'Delete' }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: /Delete|Remove/ }).last();
    if (await confirm.getByRole('button', { name: /^(Delete|Remove)$/ }).count()) {
      await confirm.getByRole('button', { name: /^(Delete|Remove)$/ }).last().click().catch(() => undefined);
    }
    await expect.poll(async () => {
      const d = await ok<any>(await root.get(`posts/${id}`));
      return Object.values(d.reactions ?? {}).reduce((a: number, b: any) => a + Number(b), 0);
    }).toBe(0);
    await page.reload();

    // comment
    const row = page.locator('.ump-comment').filter({ hasText: cbody });
    await expect(row.getByRole('button', { name: 'Delete' })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete comment?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(cbody)).toHaveCount(0);
    void comment;

    // post
    await page.getByRole('button', { name: 'Delete' }).first().click();
    await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/$/);
    expect((await root.get(`posts/${id}`)).status()).toBe(404);
  });

  test("root deletes demo_user's post through the API", async () => {
    const { id } = await ok<{ id: number }>(await user.post('posts', { data: { title: unique('Root-del user'), body: 'x' } }));
    userPosts.push(id);
    expect((await root.delete(`posts/${id}`)).ok()).toBe(true);
    expect((await root.get(`posts/${id}`)).status()).toBe(404);
  });
});
