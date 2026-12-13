import { expect } from '@playwright/test';

/** Headers every unsafe API call needs: the app-level CSRF check in
 *  middleware/csrfProtection.cjs requires X-CSRF-Protection: 1 on
 *  non-safe methods (src/apiClient.js sets it automatically in the UI). */
export const apiHeaders = (extra = {}) => ({
  'Content-Type': 'application/json',
  'X-CSRF-Protection': '1',
  ...extra,
});

/** Log in through the real login form (#campus-identifier / #campus-password). */
export async function loginViaUi(page, account) {
  await page.goto('/#login');
  await page.locator('#campus-identifier').fill(account.email);
  await page.locator('#campus-password').fill(account.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

/** Role -> the hash view App.jsx lands that role on after login. */
export const HOME_HASH = {
  student: /#dashboard$/,
  admin: /#admin$/,
  superadmin: /#superadmin$/,
};

/** UI login + assert the role home view is reached. Returns nothing;
 *  call page.context().storageState() yourself when capturing a session. */
export async function loginAndExpectHome(page, account) {
  await loginViaUi(page, account);
  await expect(page).toHaveURL(HOME_HASH[account.role] ?? HOME_HASH.student, { timeout: 30_000 });
}

/** Log in over the API on an isolated request context (keeps the page's
 *  own cookies untouched). Cookies persist inside the returned context. */
export async function apiLoginContext(browser, account, baseURL) {
  const context = await browser.newContext({ baseURL });
  const response = await context.request.post('/api/auth/login', {
    headers: apiHeaders(),
    data: { identifier: account.email, password: account.password },
  });
  return { context, response };
}

export const e2eTitle = (label) => `[e2e] ${label}`;

export const validComplaintBody = (overrides = {}) => ({
  category: 'Other',
  title: e2eTitle('Playwright dummy grievance'),
  description: '[e2e] Throwaway complaint created by the Playwright suite. Safe to delete.',
  location: 'E2E Test Location',
  urgency: 2,
  attachment: null,
  ...overrides,
});
