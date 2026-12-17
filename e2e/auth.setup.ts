// Logs each demo account in once, through the login form, and saves the
// session. A saved session that still works is reused, since login is
// rate-limited (10 a minute per IP).
import { existsSync } from 'node:fs';
import { expect, request, test as setup } from '@playwright/test';
import { ACCOUNTS, API_URL, logIn, sessionFile, type AccountKey } from './support';

async function stillLoggedIn(account: AccountKey) {
  if (!existsSync(sessionFile(account))) return false;
  const api = await request.newContext({ storageState: sessionFile(account) });
  const me = await api.get(`${API_URL}/api/auth/me`);
  const ok = me.ok() && (await me.json()).username === ACCOUNTS[account].username;
  await api.dispose();
  return ok;
}

for (const account of Object.keys(ACCOUNTS) as AccountKey[]) {
  setup(`log in as ${ACCOUNTS[account].username}`, async ({ page }) => {
    if (await stillLoggedIn(account)) return;
    await logIn(page, account);
    await expect(page.getByRole('navigation', { name: 'Your pages' })).toContainText('Settings');
    await page.context().storageState({ path: sessionFile(account) });
  });
}
