// Settings -> Dashboard (Users, Audit logs) and moderation of others' content.
import { expect, test, type APIRequestContext } from '@playwright/test';
import { ACCOUNTS, apiAs, ok, sessionFile, unique } from './support';

type AuditItem = { id: number; actor: string | null; actorRole: string | null; action: string; target: string | null; details: any };
type Me = { id: number; username: string };

async function setModRole(role: 'USER' | 'MODERATOR') {
  const admin = await apiAs('admin');
  const users = await ok<{ items: { id: number; username: string; role: string }[] }>(await admin.get('users?search=demo_mod'));
  const mod = users.items.find((u) => u.username === ACCOUNTS.mod.username)!;
  if (mod.role !== role) await ok(await admin.patch(`users/${mod.id}/role`, { data: { role } }));
  await admin.dispose();
}

test.describe('who sees the Dashboard', () => {
  test.describe('demo_user', () => {
    test.use({ storageState: sessionFile('user') });
    test('has no Dashboard tab and /settings/dashboard sends them away', async ({ page }) => {
      await page.goto('/settings/profile');
      await expect(page.getByRole('tab', { name: 'Profile' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Dashboard' })).toHaveCount(0);
      await page.goto('/settings/dashboard');
      await expect(page).toHaveURL(/\/settings\/profile$/);
      await page.goto('/settings/dashboard/audit-logs');
      await expect(page).toHaveURL(/\/settings\/profile$/);
    });
    test('the API refuses the dashboard lists with 403', async () => {
      const api = await apiAs('user');
      expect((await api.get('users')).status()).toBe(403);
      expect((await api.get('audit-logs')).status()).toBe(403);
      await api.dispose();
    });
  });

  test.describe('demo_mod', () => {
    test.use({ storageState: sessionFile('mod') });
    test('sees Audit logs only; /settings/dashboard opens it, /users is redirected', async ({ page }) => {
      await page.goto('/settings/profile');
      await page.getByRole('tab', { name: 'Dashboard' }).click();
      await expect(page).toHaveURL(/\/settings\/dashboard\/audit-logs$/);
      const rail = page.getByRole('navigation', { name: 'Dashboard' });
      await expect(rail.getByRole('button', { name: 'Audit logs' })).toBeVisible();
      await expect(rail.getByRole('button', { name: 'Users' })).toHaveCount(0);
      await page.goto('/settings/dashboard/users');
      await expect(page).toHaveURL(/\/settings\/dashboard\/audit-logs$/);
      await page.goto('/settings/dashboard');
      await expect(page).toHaveURL(/\/settings\/dashboard\/audit-logs$/);
    });
    test('an unknown dashboard path goes to Audit logs, their first item', async ({ page }) => {
      await page.goto('/settings/dashboard/nope');
      await expect(page).toHaveURL(/\/settings\/dashboard\/audit-logs$/);
    });
    test('the API refuses the users list with 403', async () => {
      const api = await apiAs('mod');
      expect((await api.get('users')).status()).toBe(403);
      await api.dispose();
    });
  });

  test.describe('demo_admin', () => {
    test.use({ storageState: sessionFile('admin') });
    test('sees Users and Audit logs; /settings/dashboard opens Users first', async ({ page }) => {
      await page.goto('/settings/dashboard');
      await expect(page).toHaveURL(/\/settings\/dashboard\/users$/);
      const rail = page.getByRole('navigation', { name: 'Dashboard' });
      await expect(rail.getByRole('button', { name: 'Users' })).toBeVisible();
      await rail.getByRole('button', { name: 'Audit logs' }).click();
      await expect(page).toHaveURL(/\/settings\/dashboard\/audit-logs$/);
      await rail.getByRole('button', { name: 'Users' }).click();
      await expect(page).toHaveURL(/\/settings\/dashboard\/users$/);
    });
    test('an unknown dashboard path goes to the first item', async ({ page }) => {
      await page.goto('/settings/dashboard/nope');
      await expect(page).toHaveURL(/\/settings\/dashboard\/users$/);
    });
  });
});

test.describe('Users (demo_admin)', () => {
  test.use({ storageState: sessionFile('admin') });
  test.afterAll(async () => { await setModRole('MODERATOR'); });

  test('lists users with their status, and shows plain text for roles the admin cannot change', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    const table = page.getByRole('table');
    await expect(table.getByRole('row', { name: /demo_mod/ })).toBeVisible();
    for (const h of ['Username', 'Name', 'Status', 'Role']) await expect(table.getByRole('columnheader', { name: h, exact: true })).toBeVisible();
    const row = (name: string) => table.getByRole('row').filter({ hasText: name });
    await expect(row('demo_user')).toContainText('NORMAL');
    await expect(row('ai_test')).toContainText('DELETED');
    await expect(row('demo_mod').getByRole('combobox')).toHaveCount(1);
    await expect(row('demo_user').getByRole('combobox')).toHaveCount(1);
    await expect(row('demo_admin').getByRole('combobox')).toHaveCount(0);
    await expect(row('demo_admin')).toContainText('ADMIN');
    await expect(row('root').getByRole('combobox')).toHaveCount(0);
    await expect(row('root')).toContainText('ROOT');
  });

  test('the role Select only offers roles below ADMIN', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    const select = page.getByLabel('Role of demo_mod');
    await expect(select).toHaveValue('MODERATOR');
    const options = await select.locator('option').allTextContents();
    expect(options.sort()).toEqual(['MODERATOR', 'USER']);
  });

  test('search by username and by name, and the no-match message', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    const table = page.getByRole('table');
    const search = page.getByLabel('Search');
    await search.fill('demo_m');
    await expect(table.getByRole('row', { name: /demo_mod/ })).toBeVisible();
    await expect(table.getByRole('cell', { name: 'demo_user', exact: true })).toHaveCount(0);
    await search.fill('Admin');
    await expect(table.getByRole('cell', { name: 'demo_admin', exact: true })).toBeVisible();
    await expect(table.getByRole('cell', { name: 'demo_mod', exact: true })).toHaveCount(0);
    await search.fill('zzz_no_such_user');
    await expect(page.getByText('No users found')).toBeVisible();
    await search.fill('');
    await expect(table.getByRole('cell', { name: 'demo_user', exact: true })).toBeVisible();
  });

  test('searching the full name shown in the Name column ("Demo Admin") finds that user', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    await page.getByLabel('Search').fill('Demo Admin');
    await expect(page.getByRole('table').getByRole('cell', { name: 'demo_admin', exact: true })).toBeVisible();
  });

  test('typing is debounced: one request after typing pauses', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    await expect(page.getByRole('table').getByRole('cell', { name: 'demo_user', exact: true })).toBeVisible();
    const requests: string[] = [];
    page.on('request', (r) => { if (/\/users\?/.test(r.url())) requests.push(r.url()); });
    await page.getByLabel('Search').pressSequentially('demo_mo', { delay: 40 });
    await expect(page.getByRole('table').getByRole('cell', { name: 'demo_mod', exact: true })).toBeVisible();
    await expect(page.getByRole('table').getByRole('cell', { name: 'demo_user', exact: true })).toHaveCount(0);
    expect(requests.length).toBe(1);
    expect(requests[0]).toContain('search=demo_mo');
  });

  test('pagination: default 20 rows, Rows offers 10/20/50, shows the range text', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    await expect(page.getByRole('table').getByRole('cell', { name: 'demo_user', exact: true })).toBeVisible();
    const rows = page.getByLabel('Rows');
    await expect(rows).toHaveValue('20');
    expect((await rows.locator('option').allTextContents()).map((s) => s.trim())).toEqual(['10', '20', '50']);
    await expect(page.getByText(/1\s*[–-]\s*\d+ of \d+/)).toBeVisible();
    await rows.selectOption('10');
    await expect(rows).toHaveValue('10');
    await expect(page.getByText(/1\s*[–-]\s*\d+ of \d+/)).toBeVisible();
  });

  test('the API respects pageSize and page', async () => {
    const api = await apiAs('admin');
    const r = await ok<{ items: unknown[]; total: number }>(await api.get('users?pageSize=10&page=2'));
    // Page 2 of 10 holds whatever is past the first 10 users (other tests may add some).
    expect(r.items.length).toBe(Math.min(10, Math.max(0, r.total - 10)));
    expect(r.total).toBeGreaterThanOrEqual(5);
    await api.dispose();
  });

  test('changing demo_mod to USER shows the alert and updates the table; change it back', async ({ page }) => {
    await page.goto('/settings/dashboard/users');
    const row = page.getByRole('table').getByRole('row').filter({ hasText: 'demo_mod' });
    const save = row.getByRole('button', { name: 'Save' });
    await expect(save).toBeDisabled();
    await page.getByLabel('Role of demo_mod').selectOption('USER');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page.getByText('demo_mod is now USER')).toBeVisible();
    await expect(page.getByLabel('Role of demo_mod')).toHaveValue('USER');
    await expect(save).toBeDisabled();
    const api = await apiAs('admin');
    const list = await ok<{ items: { username: string; role: string }[] }>(await api.get('users?search=demo_mod'));
    expect(list.items[0].role).toBe('USER');
    await api.dispose();

    await page.getByLabel('Role of demo_mod').selectOption('MODERATOR');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('demo_mod is now MODERATOR')).toBeVisible();
    await expect(page.getByLabel('Role of demo_mod')).toHaveValue('MODERATOR');
  });

  test('the API refuses own role, root, ROOT as target role, higher roles and a no-op', async () => {
    const api = await apiAs('admin');
    const users = await ok<{ items: { id: number; username: string }[] }>(await api.get('users'));
    const id = (n: string) => users.items.find((u) => u.username === n)!.id;
    expect((await api.patch(`users/${id('demo_admin')}/role`, { data: { role: 'USER' } })).status()).toBe(403);
    expect((await api.patch(`users/${id('root')}/role`, { data: { role: 'USER' } })).status()).toBe(403);
    expect((await api.patch(`users/${id('demo_user')}/role`, { data: { role: 'ROOT' } })).status()).toBeGreaterThanOrEqual(400);
    expect((await api.patch(`users/${id('demo_user')}/role`, { data: { role: 'ADMIN' } })).status()).toBe(403);
    expect((await api.patch(`users/${id('demo_user')}/role`, { data: { role: 'USER' } })).status()).toBe(400);
    await api.dispose();
  });
});

test.describe('Audit logs', () => {
  let postId: number;
  const title = unique('Audit post');

  test.beforeAll(async () => {
    const user = await apiAs('user');
    ({ id: postId } = await ok<{ id: number }>(await user.post('posts', { data: { title, body: 'audit body' } })));
    await user.dispose();
  });
  test.afterAll(async () => {
    await setModRole('MODERATOR');
    const user = await apiAs('user');
    await user.delete(`posts/${postId}`);
    await user.dispose();
  });

  test.describe('as demo_admin', () => {
    test.use({ storageState: sessionFile('admin') });

    test('columns, our post.create entry with actor and details', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      const table = page.getByRole('table');
      for (const h of ['When', 'Actor', 'Role then', 'Action', 'Target', 'Details'])
        await expect(table.getByRole('columnheader', { name: h, exact: true })).toBeVisible();
      const row = table.getByRole('row').filter({ hasText: title });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText('demo_user');
      await expect(row).toContainText('USER');
      await expect(row).toContainText('post.create');
      await expect(row).toContainText(`"postId":${postId}`);
    });

    test('filters by action', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      await page.getByLabel('Action').selectOption('post.create');
      const rows = page.getByRole('table').locator('tbody tr');
      await expect(rows.filter({ hasText: title })).toHaveCount(1);
      await expect.poll(async () => {
        const actions = (await rows.locator('td:nth-child(4)').allTextContents()).map((a) => a.trim());
        return actions.length > 0 && actions.every((a) => a === 'post.create');
      }).toBe(true);
    });

    test('filters by actor (debounced, partial match)', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      await expect(page.getByRole('table').locator('tbody tr').first()).toBeVisible();
      await page.getByLabel('Actor').fill('demo_us');
      await expect(page.getByRole('table').getByRole('row').filter({ hasText: title })).toHaveCount(1);
      await expect.poll(async () => {
        const actors = await page.getByRole('table').locator('tbody tr td:nth-child(2)').allTextContents();
        return actors.length > 0 && actors.every((a) => a.trim() === 'demo_user');
      }).toBe(true);
      await page.getByLabel('Actor').fill('zzz_nobody');
      await expect(page.getByText('No entries')).toBeVisible();
    });

    test('sees failed logins (no actor), but never ROOT entries', async () => {
      const api = await apiAs('admin');
      const failed = await ok<{ items: AuditItem[]; total: number }>(await api.get('audit-logs?action=auth.login_failed&pageSize=50'));
      expect(failed.total).toBeGreaterThan(0);
      expect(failed.items.every((i) => i.actor === null && i.actorRole === null)).toBe(true);
      const all = await ok<{ items: AuditItem[] }>(await api.get('audit-logs?pageSize=50'));
      expect(all.items.some((i) => i.actorRole === 'ROOT')).toBe(false);
      expect((await ok<{ total: number }>(await api.get('audit-logs?actor=root'))).total).toBe(0);
      await api.dispose();
    });

    test('failed logins show a dash for actor and role in the table', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      await page.getByLabel('Action').selectOption('auth.login_failed');
      const row = page.getByRole('table').locator('tbody tr').first();
      await expect(row.locator('td').nth(3)).toHaveText('auth.login_failed');
      await expect(row.locator('td').nth(1)).toHaveText('—');
      await expect(row.locator('td').nth(2)).toHaveText('—');
      await expect(row).toContainText('"username"');
    });

    test('pagination: Rows 10 limits the page and shows "1–10 of N"', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      const rows = page.getByLabel('Rows');
      await expect(rows).toHaveValue('20');
      await expect(page.getByText(/1\s*[–-]\s*20 of \d+/)).toBeVisible();
      await rows.selectOption('10');
      await expect(page.getByText(/1\s*[–-]\s*10 of \d+/)).toBeVisible();
      await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(10);
    });

    test('the role change shows up with the admin as actor, demo_mod as target and before/after', async ({ page }) => {
      await setModRole('USER');
      await setModRole('MODERATOR');
      await page.goto('/settings/dashboard/audit-logs');
      await page.getByLabel('Action').selectOption('users.role.update');
      const first = page.getByRole('table').locator('tbody tr').first();
      await expect(first).toContainText('demo_admin');
      await expect(first).toContainText('ADMIN');
      await expect(first).toContainText('demo_mod');
      await expect(first).toContainText('{"after":{"role":"MODERATOR"},"before":{"role":"USER"}}');
    });
  });

  test.describe('as demo_mod', () => {
    test.use({ storageState: sessionFile('mod') });

    test('sees USER entries, including our post.create', async ({ page }) => {
      await page.goto('/settings/dashboard/audit-logs');
      await expect(page.getByRole('table').getByRole('row').filter({ hasText: title })).toHaveCount(1);
    });

    test('never sees ADMIN/ROOT entries or failed logins (API and UI)', async ({ page }) => {
      const api = await apiAs('mod');
      const res = await ok<{ items: AuditItem[]; total: number }>(await api.get('audit-logs?pageSize=50'));
      expect(res.items.length).toBeGreaterThan(0);
      for (const i of res.items) {
        expect(['USER', 'MODERATOR']).toContain(i.actorRole);
        expect(i.actor).not.toBeNull();
      }
      expect((await ok<{ total: number }>(await api.get('audit-logs?action=auth.login_failed'))).total).toBe(0);
      expect((await ok<{ total: number }>(await api.get('audit-logs?actor=demo_admin'))).total).toBe(0);
      expect((await ok<{ total: number }>(await api.get('audit-logs?actor=root'))).total).toBe(0);
      await api.dispose();

      await page.goto('/settings/dashboard/audit-logs');
      await page.getByLabel('Action').selectOption('auth.login_failed');
      await expect(page.getByText('No entries')).toBeVisible();
      await page.getByLabel('Action').selectOption('');
      await page.getByLabel('Actor').fill('demo_admin');
      await expect(page.getByText('No entries')).toBeVisible();
    });

    test('the mod total is smaller than the admin total (hidden entries are not counted)', async () => {
      const m = await apiAs('mod');
      const a = await apiAs('admin');
      const mt = (await ok<{ total: number }>(await m.get('audit-logs'))).total;
      const at = (await ok<{ total: number }>(await a.get('audit-logs'))).total;
      expect(mt).toBeLessThan(at);
      await m.dispose();
      await a.dispose();
    });

    test('its own post entry appears with demo_mod as actor and MODERATOR role', async ({ page }) => {
      const mod = await apiAs('mod');
      const t = unique('Mod audit post');
      const { id } = await ok<{ id: number }>(await mod.post('posts', { data: { title: t, body: 'b' } }));
      try {
        await page.goto('/settings/dashboard/audit-logs');
        await page.getByLabel('Action').selectOption('post.create');
        const row = page.getByRole('table').getByRole('row').filter({ hasText: t });
        await expect(row).toContainText('demo_mod');
        await expect(row).toContainText('MODERATOR');
      } finally {
        await mod.delete(`posts/${id}`);
        await mod.dispose();
      }
    });
  });
});

test.describe('moderation', () => {
  let userPost: number, userComment: number, adminPost: number, adminComment: number, modPost: number;
  let userApi: APIRequestContext, adminApi: APIRequestContext, modApi: APIRequestContext;
  const tUser = unique('Mod target post'), cUser = unique('user comment');
  const tAdmin = unique('Admin post'), cAdmin = unique('admin comment');
  const tMod = unique('Mod post');

  test.beforeAll(async () => {
    userApi = await apiAs('user');
    adminApi = await apiAs('admin');
    modApi = await apiAs('mod');
    ({ id: userPost } = await ok<{ id: number }>(await userApi.post('posts', { data: { title: tUser, body: 'user body' } })));
    ({ id: userComment } = await ok<{ id: number }>(await userApi.post(`posts/${userPost}/comments`, { data: { body: cUser } })));
    await ok(await userApi.put(`posts/${userPost}/reaction`, { data: { reaction: 'LIKE' } }));
    await ok(await userApi.put(`comments/${userComment}/reaction`, { data: { reaction: 'HEART' } }));
    ({ id: adminPost } = await ok<{ id: number }>(await adminApi.post('posts', { data: { title: tAdmin, body: 'admin body' } })));
    ({ id: adminComment } = await ok<{ id: number }>(await adminApi.post(`posts/${adminPost}/comments`, { data: { body: cAdmin } })));
    ({ id: modPost } = await ok<{ id: number }>(await modApi.post('posts', { data: { title: tMod, body: 'mod body' } })));
  });
  test.afterAll(async () => {
    for (const [api, id] of [[userApi, userPost], [adminApi, adminPost], [modApi, modPost]] as const) {
      await api?.delete(`posts/${id}`).catch(() => undefined); // comments go with their post
    }
    await userApi?.dispose(); await adminApi?.dispose(); await modApi?.dispose();
  });

  test.describe('demo_user', () => {
    test.use({ storageState: sessionFile('user') });
    test("sees no Delete on a moderator's or admin's post or comments, and the API says 403", async ({ page }) => {
      await page.goto(`/posts/${adminPost}`);
      await expect(page.getByRole('heading', { name: tAdmin })).toBeVisible();
      await expect(page.getByText(cAdmin)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      await page.goto(`/posts/${modPost}`);
      await expect(page.getByRole('heading', { name: tMod })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      const api = await apiAs('user');
      expect((await api.delete(`posts/${modPost}`)).status()).toBe(403);
      expect((await api.delete(`comments/${adminComment}`)).status()).toBe(403);
      await api.dispose();
    });
    test('has Delete on their own post and comment', async ({ page }) => {
      await page.goto(`/posts/${userPost}`);
      await expect(page.getByRole('heading', { name: tUser })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(2);
    });
  });

  test.describe('demo_mod', () => {
    test.use({ storageState: sessionFile('mod') });

    test("cannot delete demo_admin's content: no Delete button and the API returns 403", async ({ page }) => {
      await page.goto(`/posts/${adminPost}`);
      await expect(page.getByRole('heading', { name: tAdmin })).toBeVisible();
      await expect(page.getByText(cAdmin)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      const api = await apiAs('mod');
      expect((await api.delete(`posts/${adminPost}`)).status()).toBe(403);
      expect((await api.delete(`comments/${adminComment}`)).status()).toBe(403);
      await api.dispose();
    });

    test("cannot delete demo_admin's reaction: no Delete in the Reactions dialog, API 403", async ({ page }) => {
      await ok(await adminApi.put(`posts/${adminPost}/reaction`, { data: { reaction: 'WOW' } }));
      await page.goto(`/posts/${adminPost}`);
      await page.getByRole('button', { name: /reactions\. Show who reacted/ }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Reactions' });
      await expect(dialog.getByText('@demo_admin')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      const api = await apiAs('mod');
      const admin = await ok<Me>(await adminApi.get('auth/me'));
      expect((await api.delete(`posts/${adminPost}/reactions/${admin.id}`)).status()).toBe(403);
      await api.dispose();
    });

    test("deletes demo_user's reaction from the Reactions dialog", async ({ page }) => {
      await page.goto(`/posts/${userPost}`);
      await page.getByRole('button', { name: /reactions\. Show who reacted/ }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Reactions' });
      await expect(dialog.getByText('@demo_user')).toBeVisible();
      await dialog.getByRole('button', { name: 'Delete' }).click();
      await expect(dialog.getByText('No reactions')).toBeVisible();
      const reactors = await ok<unknown[]>(await modApi.get(`posts/${userPost}/reactions`));
      expect(reactors).toHaveLength(0);
    });

    test("deletes demo_user's comment after confirming, then their post", async ({ page }) => {
      await page.goto(`/posts/${userPost}`);
      await expect(page.getByRole('heading', { name: tUser })).toBeVisible();
      const comment = page.getByRole('listitem').filter({ hasText: cUser });
      await expect(comment).toBeVisible();
      await comment.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('dialog', { name: 'Delete comment?' }).getByRole('button', { name: 'Cancel' }).click();
      await expect(comment).toBeVisible();
      await comment.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('dialog', { name: 'Delete comment?' }).getByRole('button', { name: 'Delete' }).click();
      await expect(page.getByText(cUser)).toHaveCount(0);
      await expect(page.getByText('Comments (0)')).toBeVisible();

      await page.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Delete' }).click();
      await expect(page).toHaveURL(/\/$/);
      await page.goto(`/posts/${userPost}`);
      await expect(page.getByText('Post not found')).toBeVisible();
    });

    test("sees Delete on demo_user's fresh post and comment, and deletes a comment reaction", async ({ page }) => {
      const post = await ok<{ id: number }>(await userApi.post('posts', { data: { title: unique('Second'), body: 'b' } }));
      try {
        const c = await ok<{ id: number }>(await userApi.post(`posts/${post.id}/comments`, { data: { body: 'second comment' } }));
        await ok(await userApi.put(`comments/${c.id}/reaction`, { data: { reaction: 'CLAP' } }));
        await page.goto(`/posts/${post.id}`);
        await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(2);
        await page.getByRole('listitem').filter({ hasText: 'second comment' }).getByRole('button', { name: /reactions\. Show who reacted/ }).click();
        const dialog = page.getByRole('dialog', { name: 'Reactions' });
        await dialog.getByRole('button', { name: 'Delete' }).click();
        await expect(dialog.getByText('No reactions')).toBeVisible();
      } finally {
        await userApi.delete(`posts/${post.id}`);
      }
    });
  });

  test('a moderator deleting is audited with the moderator as actor', async () => {
    const p = await ok<{ id: number }>(await userApi.post('posts', { data: { title: unique('To audit'), body: 'b' } }));
    expect((await modApi.delete(`posts/${p.id}`)).status()).toBe(204);
    const logs = await ok<{ items: AuditItem[] }>(await modApi.get('audit-logs?action=post.delete&pageSize=10'));
    expect(logs.items[0]).toMatchObject({ actor: 'demo_mod', actorRole: 'MODERATOR', target: 'demo_user' });
    expect(logs.items[0].details.postId).toBe(p.id);
  });
});
