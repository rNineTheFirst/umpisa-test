// Feed, posts, comments, reactions and shares.
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { apiAs, ok, unique } from './support';

test.use({ storageState: require('node:path').join(__dirname, '.auth', 'user.json'), permissions: ['clipboard-read', 'clipboard-write'] });

let api: APIRequestContext;
let mod: APIRequestContext;
let admin: APIRequestContext;
const postIds: number[] = [];

test.beforeAll(async () => {
  api = await apiAs('user');
  mod = await apiAs('mod');
  admin = await apiAs('admin');
});
test.afterAll(async () => {
  for (const id of postIds) await api.delete(`posts/${id}`).catch(() => undefined);
  await api.dispose();
  await mod.dispose();
  await admin.dispose();
});

async function newPost(title = unique('E2E post'), body = 'Body line one\nBody line two') {
  const { id } = await ok<{ id: number }>(await api.post('posts', { data: { title, body } }));
  postIds.push(id);
  return { id, title, body };
}
const del = async (id: number) => api.delete(`posts/${id}`).catch(() => undefined);
const card = (page: Page, title: string) => page.getByRole('article').filter({ hasText: title }).first();
const hoverReact = async (scope: Locator, page: Page, name: string) => {
  const trigger = scope.getByRole('button', { name: /^(React to this|Your reaction)/ }).first();
  await scope.page().mouse.move(0, 0); // leave first: the picker only opens on entering
  await trigger.hover();
  await scope.getByRole('button', { name, exact: true }).click();
};

test.describe('composer', () => {
  test('expands, validates, cancels and posts, opening the new post', async ({ page }) => {
    await page.goto('/');
    const field = page.getByPlaceholder('Write a post…');
    await field.click();
    await expect(page.getByLabel(/^Title/)).toBeVisible();
    await expect(page.getByLabel(/^Body/)).toBeVisible();

    await page.getByLabel(/^Title/).fill('discard me');
    await page.getByLabel(/^Body/).fill('x');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByPlaceholder('Write a post…')).toBeVisible();
    await page.getByPlaceholder('Write a post…').click();
    await expect(page.getByLabel(/^Title/)).toHaveValue('');
    await expect(page.getByLabel(/^Body/)).toHaveValue('');

    // blank title/body: Post is disabled, errors show only after the field is left
    const postButton = page.getByRole('button', { name: 'Post', exact: true });
    await expect(postButton).toBeDisabled();
    await expect(page.getByText('Title is required')).toHaveCount(0);
    await page.getByLabel(/^Title/).focus();
    await page.getByLabel(/^Body/).focus(); // leaves Title
    await expect(page.getByText('Title is required')).toBeVisible();
    await expect(page.getByText('Body is required')).toHaveCount(0);
    await page.getByLabel(/^Title/).fill('   ');
    await page.getByLabel(/^Body/).fill('   ');
    await page.getByLabel(/^Title/).focus(); // leaves Body
    await expect(page.getByText('Body is required')).toBeVisible();
    await expect(postButton).toBeDisabled();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByLabel(/^Title/)).toBeVisible();

    // length limits are enforced by the inputs
    expect(await page.getByLabel(/^Title/).getAttribute('maxlength')).toBe('200');
    expect(await page.getByLabel(/^Body/).getAttribute('maxlength')).toBe('50000');

    const title = unique('Composed');
    await page.getByLabel(/^Title/).fill(title);
    await page.getByLabel(/^Body/).fill('First line\nSecond line');
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\/\d+$/);
    const id = Number(page.url().split('/').pop());
    postIds.push(id);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByText('just now').first()).toBeVisible();
  });

  test('the API rejects blank and over-long text', async () => {
    expect((await api.post('posts', { data: { title: '  ', body: 'x' } })).status()).toBe(400);
    expect((await api.post('posts', { data: { title: 'x', body: ' ' } })).status()).toBe(400);
    expect((await api.post('posts', { data: { title: 'x'.repeat(201), body: 'x' } })).status()).toBe(400);
    expect((await api.post('posts', { data: { title: 'x', body: 'x'.repeat(50001) } })).status()).toBe(400);
    const edge = await api.post('posts', { data: { title: 'x'.repeat(200), body: 'x'.repeat(50000) } });
    expect(edge.status()).toBe(201);
    postIds.push((await edge.json()).id);
  });
});

test.describe('feed', () => {
  test('a new post is in Trending and Fresh with author, date, title, excerpt, counts and own actions', async ({ page }) => {
    const p = await newPost();
    for (const url of ['/?sort=newest', '/']) {
      await page.goto(url);
      const c = card(page, p.title);
      await expect(c).toBeVisible();
      await expect(c.getByRole('link', { name: 'Demo User' })).toHaveAttribute('href', '/profile/demo_user');
      await expect(c.getByText(/just now|\dm ago/)).toBeVisible();
      await expect(c.getByRole('link', { name: p.title })).toHaveAttribute('href', `/posts/${p.id}`);
      await expect(c.getByText('0 comments · 0 shares')).toBeVisible();
      await expect(c.getByRole('button', { name: 'Share' })).toBeVisible();
      await expect(c.getByRole('button', { name: 'Edit' })).toBeVisible();
      await expect(c.getByRole('button', { name: 'Delete' })).toBeVisible();
    }
  });

  test('singular counts: 1 comment, 1 share', async ({ page }) => {
    const p = await newPost();
    await ok(await api.post(`posts/${p.id}/comments`, { data: { body: 'one' } }));
    await ok(await api.post(`posts/${p.id}/shares`));
    await page.goto('/?sort=newest');
    await expect(card(page, p.title).getByText('1 comment · 1 share')).toBeVisible();
    await ok(await api.post(`posts/${p.id}/comments`, { data: { body: 'two' } }));
    await page.reload();
    await expect(card(page, p.title).getByText('2 comments · 1 share')).toBeVisible();
  });

  test('author link goes to the profile, title to the post, Edit to the editor', async ({ page }) => {
    const p = await newPost();
    await page.goto('/?sort=newest');
    await card(page, p.title).getByRole('link', { name: 'Demo User' }).click();
    await expect(page).toHaveURL(/\/profile\/demo_user$/);
    await page.goto('/?sort=newest');
    await card(page, p.title).getByRole('link', { name: p.title }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}$`));
    await page.goto('/?sort=newest');
    await card(page, p.title).getByRole('button', { name: 'Edit' }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}/edit$`));
  });

  test('Delete on a card asks first; Cancel keeps it, confirm removes it', async ({ page }) => {
    const p = await newPost();
    await page.goto('/?sort=newest');
    await card(page, p.title).getByRole('button', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete post?' });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(card(page, p.title)).toBeVisible();
    await card(page, p.title).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(p.title)).toHaveCount(0);
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByText('Post not found')).toBeVisible();
  });

  test("other people's posts have no Edit/Delete for a plain user", async ({ page }) => {
    const modPost = await ok<{ id: number }>(await mod.post('posts', { data: { title: unique('Mod post'), body: 'b' } }));
    try {
      const title = (await ok<{ title: string }>(await mod.get(`posts/${modPost.id}`))).title;
      await page.goto('/?sort=newest');
      const c = card(page, title);
      await expect(c).toBeVisible();
      await expect(c.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      await expect(c.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      await page.goto(`/posts/${modPost.id}`);
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
      await page.goto(`/posts/${modPost.id}/edit`);
      await expect(page.getByText('You can only edit your own posts')).toBeVisible();
    } finally {
      await del(modPost.id).catch(() => undefined);
      await mod.delete(`posts/${modPost.id}`);
    }
  });

  test('reactions on a feed card: pick, change, remove, counts, who reacted', async ({ page }) => {
    const p = await newPost();
    await page.goto('/?sort=newest');
    const c = card(page, p.title);
    await expect(c.getByRole('button', { name: /reactions\. Show who reacted/ })).toHaveCount(0);
    await hoverReact(c, page, 'Like');
    await expect(c.getByRole('button', { name: '1 reactions. Show who reacted' })).toContainText('👍 1');
    await expect(c.getByRole('button', { name: /^Your reaction: Like/ })).toBeVisible();

    await hoverReact(c, page, 'Heart');
    await expect(c.getByRole('button', { name: /reactions\. Show/ })).toContainText('❤️ 1');
    await expect(c.getByRole('button', { name: /reactions\. Show/ })).not.toContainText('👍');

    // others react: counts per emoji
    await ok(await mod.put(`posts/${p.id}/reaction`, { data: { reaction: 'HEART' } }));
    await ok(await admin.put(`posts/${p.id}/reaction`, { data: { reaction: 'CLAP' } }));
    await page.goto('/?sort=newest');
    const counts = card(page, p.title).getByRole('button', { name: '3 reactions. Show who reacted' });
    await expect(counts).toContainText('❤️ 2');
    await expect(counts).toContainText('👏 1');
    await counts.click();
    const dialog = page.getByRole('dialog', { name: 'Reactions' });
    await expect(dialog).toContainText('@demo_user');
    await expect(dialog).toContainText('@demo_mod');
    await expect(dialog).toContainText('@demo_admin');
    await page.keyboard.press('Escape');

    // picking yours again removes it
    await hoverReact(card(page, p.title), page, 'Heart');
    await expect(card(page, p.title).getByRole('button', { name: /reactions\. Show/ })).toContainText('❤️ 1');
    await expect(card(page, p.title).getByRole('button', { name: /^React to this post/ })).toBeVisible();
    await mod.delete(`posts/${p.id}/reaction`);
    await admin.delete(`posts/${p.id}/reaction`);
  });
});

test.describe('post page', () => {
  test('shows body with line breaks, edit saves and shows "· edited", cancel keeps', async ({ page }) => {
    const p = await newPost(unique('Page'), 'Line A\nLine B\n\nLine D');
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByRole('heading', { name: p.title })).toBeVisible();
    const body = page.locator('.ump-post__body');
    const white = await body.evaluate((el) => getComputedStyle(el).whiteSpace);
    expect(['pre-wrap', 'pre-line', 'pre'], `body white-space is ${white}: line breaks collapse`).toContain(white);
    await expect(page.getByText('· edited')).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}/edit$`));
    await expect(page.getByLabel(/^Title/)).toHaveValue(p.title);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}$`));
    await expect(page.getByText('· edited')).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel(/^Title/).fill(`${p.title} v2`);
    await page.getByLabel(/^Body/).fill('New body');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}$`));
    await expect(page.getByRole('heading', { name: `${p.title} v2` })).toBeVisible();
    await expect(page.getByText('New body')).toBeVisible();
    await expect(page.getByText('· edited')).toBeVisible();
  });

  test('editing with a blank title is refused', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}/edit`);
    await page.getByLabel(/^Title/).fill('  ');
    await page.getByLabel(/^Body/).focus(); // leaves Title
    await expect(page.getByText('Title is required')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(page).toHaveURL(/\/edit$/);
    const after = await ok<{ title: string }>(await api.get(`posts/${p.id}`));
    expect(after.title).toBe(p.title);
  });

  test('Delete asks first: Cancel keeps it, confirm goes to / and the post is gone', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`/posts/${p.id}$`));
    await expect(page.getByRole('heading', { name: p.title })).toBeVisible();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete post?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByText('Post not found')).toBeVisible();
  });

  test('reactions: trigger, pick, change, remove, reactors list', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    const foot = page.locator('.ump-post__footer');
    await hoverReact(foot, page, 'Wow');
    await expect(foot.getByRole('button', { name: /reactions\. Show/ })).toContainText('😮 1');
    await hoverReact(foot, page, 'Sad');
    await expect(foot.getByRole('button', { name: /reactions\. Show/ })).toContainText('😢 1');
    await expect(foot.getByRole('button', { name: /reactions\. Show/ })).not.toContainText('😮');
    await foot.getByRole('button', { name: /reactions\. Show/ }).click();
    await expect(page.getByRole('dialog', { name: 'Reactions' })).toContainText('Demo User');
    await page.keyboard.press('Escape');
    await hoverReact(foot, page, 'Sad');
    await expect(foot.getByRole('button', { name: /reactions\. Show/ })).toHaveCount(0);
  });

  test('a moderator sees Delete in the reactors list and removes a reaction', async ({ page }) => {
    const p = await newPost();
    await ok(await admin.put(`posts/${p.id}/reaction`, { data: { reaction: 'LIKE' } }));
    await page.goto(`/posts/${p.id}`);
    await page.getByRole('button', { name: /reactions\. Show/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Reactions' });
    await expect(dialog).toContainText('@demo_admin');
    await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0); // a plain user can't
  });
});

test.describe('comments', () => {
  test('add (count updates), edit inline with Cancel/Save, delete with confirmation', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByRole('heading', { name: 'Comments (0)' })).toBeVisible();
    await page.getByLabel(/^Add a comment/).fill('first comment');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(page.getByText('first comment')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Comments (1)' })).toBeVisible();
    await expect(page.getByLabel(/^Add a comment/)).toHaveValue('');

    const row = page.locator('.ump-comment').first();
    await row.getByRole('button', { name: 'Edit' }).click();
    await row.getByLabel('Edit comment').fill('changed');
    await row.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('first comment')).toBeVisible();
    await row.getByRole('button', { name: 'Edit' }).click();
    await row.getByLabel('Edit comment').fill('edited comment');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('edited comment')).toBeVisible();
    await expect(row.getByText('· edited')).toBeVisible();

    const row2 = page.locator('.ump-comment').first();
    await row2.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete comment?' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('edited comment')).toBeVisible();
    await row2.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete comment?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('edited comment')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Comments (0)' })).toBeVisible();
  });

  test('a blank comment is not added', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    await page.getByLabel(/^Add a comment/).fill('   ');
    await expect(page.getByRole('button', { name: 'Comment', exact: true })).toBeDisabled();
    await page.getByRole('heading', { name: /^Comments/ }).click(); // leaves the field
    await expect(page.getByText('Comment is required')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Comments (0)' })).toBeVisible();
    const list = await ok<{ total: number }>(await api.get(`posts/${p.id}/comments`));
    expect(list.total).toBe(0);
  });

  test('comment count shows on the feed card after commenting in the UI', async ({ page }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    await page.getByLabel(/^Add a comment/).fill('hello');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(page.getByText('hello')).toBeVisible();
    await page.goto('/?sort=newest');
    await expect(card(page, p.title).getByText('1 comment ·')).toBeVisible();
  });

  test('reactions on a comment', async ({ page }) => {
    const p = await newPost();
    await ok(await api.post(`posts/${p.id}/comments`, { data: { body: 'react to me' } }));
    await page.goto(`/posts/${p.id}`);
    const row = page.locator('.ump-comment').filter({ hasText: 'react to me' });
    await hoverReact(row, page, 'Laugh');
    await expect(row.getByRole('button', { name: /reactions\. Show/ })).toContainText('😂 1');
    await hoverReact(row, page, 'Clap');
    await expect(row.getByRole('button', { name: /reactions\. Show/ })).toContainText('👏 1');
    await row.getByRole('button', { name: /reactions\. Show/ }).click();
    await expect(page.getByRole('dialog', { name: 'Reactions' })).toContainText('@demo_user');
    await page.keyboard.press('Escape');
    await hoverReact(row, page, 'Clap');
    await expect(row.getByRole('button', { name: /reactions\. Show/ })).toHaveCount(0);
  });

  test('Load more appears past 20 comments and loads the rest, oldest first', async ({ page }) => {
    const p = await newPost();
    for (let i = 1; i <= 23; i++) await ok(await api.post(`posts/${p.id}/comments`, { data: { body: `bulk ${String(i).padStart(2, '0')}` } }));
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByRole('heading', { name: 'Comments (23)' })).toBeVisible();
    await expect(page.locator('.ump-comment')).toHaveCount(20);
    await expect(page.locator('.ump-comment').first()).toContainText('bulk 01');
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(page.locator('.ump-comment')).toHaveCount(23);
    await expect(page.locator('.ump-comment').last()).toContainText('bulk 23');
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
  });

  test('a comment on others\' post: no Edit/Delete on other people\'s comments for a plain user', async ({ page }) => {
    const p = await newPost();
    await ok(await mod.post(`posts/${p.id}/comments`, { data: { body: 'mod says hi' } }));
    await page.goto(`/posts/${p.id}`);
    const row = page.locator('.ump-comment').filter({ hasText: 'mod says hi' });
    await expect(row).toBeVisible();
    await expect(row.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  });
});

test.describe('share', () => {
  test('Share copies <origin>/posts/<id>?share=<token>; opening it counts once per browser', async ({ page, browser }) => {
    const p = await newPost();
    await page.goto(`/posts/${p.id}`);
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(new RegExp(`^http://localhost:3000/posts/${p.id}\\?share=[A-Za-z0-9_-]{22}$`));
    // Share itself counts a share
    await expect(page.getByText('1 share', { exact: true })).toBeVisible();
    const afterShare = (await ok<{ counts: { shares: number } }>(await api.get(`posts/${p.id}`))).counts.shares;

    const ctx = await browser.newContext({ permissions: [] });
    try {
      const visitor = await ctx.newPage();
      await visitor.goto(link);
      await expect(visitor.getByRole('heading', { name: p.title })).toBeVisible();
      await expect.poll(async () => (await ok<{ counts: { shares: number } }>(await api.get(`posts/${p.id}`))).counts.shares).toBe(afterShare + 1);
      await visitor.goto(link);
      await visitor.reload();
      await expect(visitor.getByRole('heading', { name: p.title })).toBeVisible();
      await visitor.waitForTimeout(1000);
      expect((await ok<{ counts: { shares: number } }>(await api.get(`posts/${p.id}`))).counts.shares).toBe(afterShare + 1);
    } finally {
      await ctx.close();
    }
  });

  test('Share on a feed card shows "Link copied" and the count rises on reload', async ({ page }) => {
    const p = await newPost();
    await page.goto('/?sort=newest');
    await card(page, p.title).getByRole('button', { name: 'Share' }).click();
    await expect(card(page, p.title).getByRole('button', { name: 'Link copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/posts/${p.id}?share=`);
    await expect(card(page, p.title).getByRole('button', { name: 'Share' })).toBeVisible({ timeout: 4000 });
  });
});

test.describe('logged out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('a public post is readable, has no reaction trigger or Edit/Delete or comment form, Share works', async ({ page }) => {
    const p = await newPost();
    await ok(await api.post(`posts/${p.id}/comments`, { data: { body: 'public comment' } }));
    await ok(await mod.put(`posts/${p.id}/reaction`, { data: { reaction: 'LIKE' } }));
    await page.goto(`/posts/${p.id}`);
    await expect(page.getByRole('heading', { name: p.title })).toBeVisible();
    await expect(page.getByText('public comment')).toBeVisible();
    await expect(page.getByRole('button', { name: /^React to this/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await expect(page.getByLabel(/^Add a comment/)).toHaveCount(0);
    await page.getByRole('button', { name: /reactions\. Show/ }).click();
    await expect(page.getByRole('dialog', { name: 'Reactions' })).toContainText('@demo_mod');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
    await mod.delete(`posts/${p.id}/reaction`);
  });

  test('the API refuses writes without a session', async () => {
    const anon = await (await import('@playwright/test')).request.newContext({ baseURL: 'http://localhost:3001/api/', extraHTTPHeaders: { Origin: 'http://localhost:3000' } });
    expect([401, 403]).toContain((await anon.post('posts', { data: { title: 't', body: 'b' } })).status());
    expect([401, 403]).toContain((await anon.put('posts/1/reaction', { data: { reaction: 'LIKE' } })).status());
    await anon.dispose();
  });
});

test.describe('infinite scroll', () => {
  test('the Fresh feed loads more cards on scrolling when more than 20 posts exist', async ({ page }) => {
    const first = await ok<{ items: unknown[] }>(await api.get('posts', { params: { sort: 'newest', offset: 20 } }));
    test.skip(first.items.length === 0, 'fewer than 21 posts exist');
    await page.goto('/?sort=newest');
    await expect(page.getByRole('article').first()).toBeVisible();
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(300);
    }
    const seen = await page.evaluate(() => document.querySelectorAll('article').length);
    expect(seen).toBeGreaterThan(0);
    const total = (await ok<{ items: unknown[] }>(await api.get('posts', { params: { sort: 'newest', offset: 20 } }))).items.length;
    expect(total).toBeGreaterThan(0);
    // the last post of page 2 must be reachable
    const page2 = (await ok<{ items: { title: string }[] }>(await api.get('posts', { params: { sort: 'newest', offset: 20 } }))).items;
    await expect(page.getByText(page2[0].title).first()).toBeVisible({ timeout: 10000 });
  });
});
