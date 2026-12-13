import { test, expect } from '@playwright/test';
import { byKey } from './accounts.cjs';
import { apiHeaders, loginViaUi } from './helpers.js';

test.describe('anonymous / login', () => {
  test('landing page renders and routes to the login form', async ({ page }) => {
    await page.goto('/');
    // MaskedHeading splits its text into animated spans, so assert on a
    // plain-text element of the same section instead.
    await expect(page.getByText('Institutional Trust & Mission')).toBeVisible();
    await page.goto('/#login');
    await expect(page.locator('#campus-identifier')).toBeVisible();
    await expect(page.locator('#campus-password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  });

  test('verified student can log in through the UI and reaches the dashboard', async ({ page }) => {
    await loginViaUi(page, byKey.studentVerified);
    await expect(page).toHaveURL(/#dashboard$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /welcome back, e2e verified student/i })).toBeVisible();
  });

  test('wrong password shows the generic invalid-credentials message', async ({ page }) => {
    await loginViaUi(page, { ...byKey.studentRejectedCor, password: 'WrongPassword!1' });
    await expect(page.getByRole('status').filter({ hasText: 'Invalid email or password.' })).toBeVisible();
  });

  test('inactive (deactivated) student cannot log in', async ({ page }) => {
    const response = await page.request.post('/api/auth/login', {
      headers: apiHeaders(),
      data: { identifier: byKey.studentInactive.email, password: byKey.studentInactive.password },
    });
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ message: 'Invalid email or password.' });
  });

  test('protected view without a session redirects to #login; API rejects with 401', async ({ page }) => {
    await page.goto('/#dashboard');
    await expect(page).toHaveURL(/#login$/);
    const response = await page.request.get('/api/complaints');
    expect(response.status()).toBe(401);
  });

  test('unsafe API call without the CSRF header is rejected (403)', async ({ page }) => {
    const response = await page.request.post('/api/auth/login', {
      data: { identifier: byKey.studentVerified.email, password: byKey.studentVerified.password },
    });
    expect(response.status()).toBe(403);
  });
});
