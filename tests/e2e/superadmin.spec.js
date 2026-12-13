import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, request as apiRequest } from '@playwright/test';

const authDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.auth');

test.describe('dummy superadmin (storageState session)', () => {
  test('superadmin console UI loads with the platform overview', async ({ page }) => {
    await page.goto('/#superadmin');
    // The sidebar brand is hidden at this viewport; the content heading is the stable assert.
    await expect(page.getByRole('heading', { name: 'Institution overview' })).toBeVisible();
  });

  test('accounts API lists the dummy admin + superadmin and overview counts resolve', async ({ page }) => {
    const accounts = await page.request.get('/api/auth/accounts');
    expect(accounts.ok(), await accounts.text()).toBeTruthy();
    const { accounts: rows } = await accounts.json();
    expect(rows).toContainEqual(expect.objectContaining({ id: 'e2e-admin1', role: 'admin' }));
    expect(rows).toContainEqual(expect.objectContaining({ id: 'e2e-super1', role: 'superadmin' }));

    const overview = await page.request.get('/api/auth/superadmin/overview');
    expect(overview.ok()).toBeTruthy();
    const body = await overview.json();
    expect(body.overview).toBeTruthy();
  });

  test('a plain admin is forbidden from superadmin account management (403)', async ({ baseURL }) => {
    const adminApi = await apiRequest.newContext({
      baseURL,
      storageState: path.join(authDir, 'admin.json'),
    });
    const response = await adminApi.get('/api/auth/accounts');
    expect(response.status()).toBe(403);
    await adminApi.dispose();
  });
});
