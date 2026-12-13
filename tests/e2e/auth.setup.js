import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as setup, expect } from '@playwright/test';
import { byKey } from './accounts.cjs';
import { loginViaUi, HOME_HASH } from './helpers.js';

const authDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.auth');

// Logs each main role in through the real UI once and saves the HttpOnly
// session cookie as storageState for the role projects. mustChange /
// unverified / blocked / inactive accounts are exercised per-test instead,
// because their login lands elsewhere (or fails).
for (const key of ['studentVerified', 'admin', 'superadmin']) {
  setup(`authenticate as ${key}`, async ({ page }) => {
    const account = byKey[key];
    await loginViaUi(page, account);
    // Remote (Neon) Postgres can take >10s to answer a login under load.
    await expect(page).toHaveURL(HOME_HASH[account.role], { timeout: 30_000 });
    await page.context().storageState({ path: path.join(authDir, `${key}.json`) });
  });
}
