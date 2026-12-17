// Share rate limit. RUN THIS ALONE, LAST: sharing stays blocked for a minute
// afterwards (the limit is per IP), which breaks the other specs' Share tests.
import { expect, test } from '@playwright/test';
import { apiAs, ok, sessionFile, unique } from './support';

test.use({ storageState: sessionFile('user'), permissions: ['clipboard-read', 'clipboard-write'] });

let postId: number;
const title = unique('E2E limits');

test.beforeAll(async () => {
  const api = await apiAs('user');
  ({ id: postId } = await ok<{ id: number }>(await api.post('posts', { data: { title, body: 'limit body' } })));
  await api.dispose();
});
test.afterAll(async () => {
  const api = await apiAs('user');
  await api.delete(`posts/${postId}`).catch(() => undefined);
  await api.dispose();
});

test('the 21st share in a minute is 429, and the Share button shows the error', async ({ page }) => {
  const api = await apiAs('user');
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) statuses.push((await api.post(`posts/${postId}/shares`)).status());
  await api.dispose();
  expect(statuses.slice(0, 20).every((s) => s === 201 || s === 200)).toBe(true);
  expect(statuses[20]).toBe(429);

  await page.goto(`/posts/${postId}`);
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByRole('button', { name: 'Link copied' })).toHaveCount(0);
  const failed = page.locator('button[aria-live="polite"]').filter({ hasNotText: /^(Share|Link copied)$/ });
  await expect(failed).toBeVisible();
  // it goes back to "Share" after about 2 s
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible({ timeout: 4000 });
});
