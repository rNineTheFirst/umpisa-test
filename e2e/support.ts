// Shared by the end-to-end tests: the demo accounts, their saved sessions,
// and API clients for setting up and cleaning up test data.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { request, type APIRequestContext, type Page } from '@playwright/test';

// The demo passwords are in the API's .env; Root's (ROOT_PASSWORD) in the frontend's.
// Read as written after the first "=" (surrounding quotes removed): Node's own
// .env reader would cut an unquoted value at "#", which passwords may contain.
// Variables already set in the environment win.
for (const app of ['umpisa-test-be', 'umpisa-test-fe']) {
  const file = path.join(__dirname, '..', app, '.env');
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
}

export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';

export const ACCOUNTS = {
  user: { username: 'demo_user', passwordEnv: 'DB_DEMO_USER_PASSWORD', name: 'Demo User' },
  mod: { username: 'demo_mod', passwordEnv: 'DB_DEMO_MOD_PASSWORD', name: 'Demo Moderator' },
  admin: { username: 'demo_admin', passwordEnv: 'DB_DEMO_ADMIN_PASSWORD', name: 'Demo Admin' },
  // TEMP status: can only change their password (never completed in the tests).
  temp: { username: 'demo_temp', passwordEnv: 'DB_DEMO_TEMP_PASSWORD', name: 'Demo Temp' },
  root: { username: 'root', passwordEnv: 'ROOT_PASSWORD', name: 'Admin Root' },
} as const;
export type AccountKey = keyof typeof ACCOUNTS;

export function password(account: AccountKey) {
  const value = process.env[ACCOUNTS[account].passwordEnv];
  if (!value) throw new Error(`Set ${ACCOUNTS[account].passwordEnv} in an app's .env to run the e2e tests`);
  return value;
}

/** Where each account's logged-in session is saved by auth.setup.ts. */
export const sessionFile = (account: AccountKey) => path.join(__dirname, '.auth', `${account}.json`);

/** An API client logged in as the account (its saved session), for setup and clean-up. */
export async function apiAs(account: AccountKey): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: `${API_URL}/api/`,
    storageState: sessionFile(account),
    // The API's CSRF check wants the frontend's origin on changes.
    extraHTTPHeaders: { Origin: BASE_URL },
  });
}

/** Fails with the API's message when a set-up or clean-up call doesn't succeed. */
export async function ok<T = unknown>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
  if (!response.ok()) throw new Error(`${response.url()} answered ${response.status()}: ${await response.text()}`);
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Text unique to this run, so tests find their own posts and comments. */
export const unique = (label: string) => `${label} ${Date.now().toString(36)}`;

/** A 1x1 PNG for upload tests. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/** Logs in through the login form. */
export async function logIn(page: Page, account: AccountKey) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(ACCOUNTS[account].username);
  await page.getByLabel('Password', { exact: true }).fill(password(account));
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.getByText('Log out').waitFor();
}
