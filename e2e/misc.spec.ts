// Reactors dialog on feed cards, dashboard paging, reaction picker details.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiAs, ok, sessionFile, unique } from './support';

let user: APIRequestContext;
let admin: APIRequestContext;
const postIds: number[] = [];

test.beforeAll(async () => {
  user = await apiAs('user');
  admin = await apiAs('admin');
});
test.afterAll(async () => {
  for (const id of postIds) await user.delete(`posts/${id}`).catch(() => undefined);
  await user.dispose();
  await admin.dispose();
});

async function newPost() {
  const title = unique('E2E misc');
  const { id } = await ok<{ id: number }>(await user.post('posts', { data: { title, body: 'misc body' } }));
  postIds.push(id);
  return { id, title };
}
const card = (page: Page, title: string) => page.getByRole('article').filter({ hasText: title }).first();

async function modRole() {
  const users = await ok<{ items: { username: string; role: string }[] }>(await admin.get('users?search=demo_mod'));
  return users.items.find((u) => u.username === 'demo_mod')?.role;
}

test.describe('reactors dialog on a feed card', () => {
  test.describe('as demo_mod', () => {
    test.use({ storageState: sessionFile('mod') });
    test('Delete removes demo_user\'s reaction and the card counts update', async ({ page }) => {
      test.skip((await modRole()) !== 'MODERATOR', 'demo_mod is temporarily not a moderator');
      const p = await newPost();
      await ok(await user.put(`posts/${p.id}/reaction`, { data: { reaction: 'LIKE' } }));
      await page.goto('/?sort=newest');
      const counts = card(page, p.title).getByRole('button', { name: '1 reactions. Show who reacted' });
      await expect(counts).toContainText('👍 1');
      await counts.click();
      const dialog = page.getByRole('dialog', { name: 'Reactions' });
      await expect(dialog).toContainText('@demo_user');
      await dialog.getByRole('button', { name: 'Delete' }).click();
      await expect(dialog.getByText('No reactions')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(card(page, p.title).getByRole('button', { name: /reactions\. Show/ })).toHaveCount(0);
      expect(await ok<unknown[]>(await user.get(`posts/${p.id}/reactions`))).toHaveLength(0);
    });
  });

  test.describe('as demo_user', () => {
    test.use({ storageState: sessionFile('user') });
    test('no Delete on others\' reactions (only their own)', async ({ page }) => {
      const p = await newPost();
      const mod = await apiAs('mod');
      try {
        await ok(await mod.put(`posts/${p.id}/reaction`, { data: { reaction: 'HEART' } }));
        await ok(await user.put(`posts/${p.id}/reaction`, { data: { reaction: 'LIKE' } }));
        await page.goto('/?sort=newest');
        await card(page, p.title).getByRole('button', { name: '2 reactions. Show who reacted' }).click();
        const dialog = page.getByRole('dialog', { name: 'Reactions' });
        await expect(dialog).toContainText('@demo_mod');
        await expect(dialog).toContainText('@demo_user');
        // a user may delete their own reaction (canDelete is true for the author), never demo_mod's
        const row = (name: string) => dialog.getByRole('listitem').filter({ hasText: name });
        await expect(row('@demo_mod').getByRole('button', { name: 'Delete' })).toHaveCount(0);
        await expect(row('@demo_user').getByRole('button', { name: 'Delete' })).toHaveCount(1);
      } finally {
        await mod.dispose();
      }
    });
  });
});

test.describe('dashboard paging (demo_admin)', () => {
  test.use({ storageState: sessionFile('admin') });
  const nextBtn = (page: Page) => page.getByRole('button', { name: /next/i });
  const prevBtn = (page: Page) => page.getByRole('button', { name: /prev/i });

  test('Users: Rows 10 pages 1–10 / remaining, Rows 20 shows all', async ({ page }) => {
    const total = (await ok<{ total: number }>(await admin.get('users'))).total;
    test.skip(total < 11, 'needs more than 10 accounts');
    await page.goto('/settings/dashboard/users');
    const rows = page.locator('tbody tr');
    // The page's search debounce (300 ms) also runs once on load and resets to page 1: wait it out
    // (known app quirk: paging within 300 ms of opening the tab snaps back to page 1).
    await expect(rows.first()).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByLabel('Rows').selectOption('10');
    await expect(page.getByText(new RegExp(`1\\s*[–-]\\s*10 of ${total}`))).toBeVisible();
    await expect(rows).toHaveCount(10);
    const firstPage = await rows.locator('td:nth-child(1)').allTextContents();
    await nextBtn(page).click();
    await expect(page.getByText(new RegExp(`11\\s*[–-]\\s*${total} of ${total}`))).toBeVisible();
    await expect(rows).toHaveCount(total - 10);
    const secondPage = await rows.locator('td:nth-child(1)').allTextContents();
    expect(secondPage.filter((n) => firstPage.includes(n))).toEqual([]);
    await prevBtn(page).click();
    await expect(page.getByText(new RegExp(`1\\s*[–-]\\s*10 of ${total}`))).toBeVisible();
    await expect(rows).toHaveCount(10);
    await page.getByLabel('Rows').selectOption('20');
    await expect(page.getByText(new RegExp(`1\\s*[–-]\\s*${total} of ${total}`))).toBeVisible();
    await expect(rows).toHaveCount(total);
  });

  test('Audit logs: next page shows different entries and a new range', async ({ page }) => {
    const total = (await ok<{ total: number }>(await admin.get('audit-logs'))).total;
    test.skip(total < 11, 'needs more than 10 entries');
    await page.goto('/settings/dashboard/audit-logs');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByLabel('Rows').selectOption('10');
    await expect(page.getByText(/1\s*[–-]\s*10 of \d+/)).toBeVisible();
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(10);
    const first = await rows.locator('td:nth-child(1)').first().textContent();
    const firstIds = await rows.allInnerTexts();
    await nextBtn(page).click();
    await expect(page.getByText(/11\s*[–-]\s*\d+ of \d+/)).toBeVisible();
    await expect(page.getByText(/^1\s*[–-]\s*10 of/)).toHaveCount(0);
    await expect.poll(async () => (await rows.allInnerTexts())[0]).not.toBe(firstIds[0]);
    // other tests add entries meanwhile, so rows may shift between pages: no strict overlap check
    expect((await rows.allInnerTexts()).length).toBeGreaterThan(0);
    expect(first).toBeTruthy();
  });
});

test.describe('reaction picker details', () => {
  const trigger = (page: Page, title: string) => card(page, title).getByRole('button', { name: /^(React to this|Your reaction)/ });

  test.describe('mouse', () => {
    test.use({ storageState: sessionFile('user') });
    test('hover cycles the trigger emoji', async ({ page }) => {
      const p = await newPost();
      await page.goto('/?sort=newest');
      const t = trigger(page, p.title);
      await page.mouse.move(0, 0);
      await t.hover();
      const seen = new Set<string>();
      for (let i = 0; i < 10; i++) {
        seen.add((await t.textContent()) ?? '');
        await page.waitForTimeout(100);
      }
      expect(seen.size, 'trigger emoji should change while hovered').toBeGreaterThan(2);
    });
  });

  test.describe('reduced motion', () => {
    test.use({ storageState: sessionFile('user') });
    test('hover does not cycle', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const p = await newPost();
      await page.goto('/?sort=newest');
      const t = trigger(page, p.title);
      await page.mouse.move(0, 0);
      await t.hover();
      const seen = new Set<string>();
      for (let i = 0; i < 10; i++) {
        seen.add((await t.textContent()) ?? '');
        await page.waitForTimeout(100);
      }
      expect(seen.size).toBe(1);
    });
  });

  test.describe('touch', () => {
    test.use({ storageState: sessionFile('user'), hasTouch: true, isMobile: true });
    test('tapping the trigger opens the picker and tapping an emoji reacts', async ({ page }) => {
      const p = await newPost();
      await page.goto('/?sort=newest');
      const c = card(page, p.title);
      await trigger(page, p.title).tap();
      await expect(c.getByRole('group', { name: 'Reactions for this post' })).toBeVisible();
      await c.getByRole('button', { name: 'Wow', exact: true }).tap();
      await expect(c.getByRole('button', { name: '1 reactions. Show who reacted' })).toContainText('😮 1');
      await expect(c.getByRole('group', { name: 'Reactions for this post' })).toHaveCount(0);
    });
  });
});
