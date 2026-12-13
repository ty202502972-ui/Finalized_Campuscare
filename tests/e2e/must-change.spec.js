import { test, expect } from '@playwright/test';
import { byKey } from './accounts.cjs';
import { loginViaUi } from './helpers.js';

// NOTE: this test changes the seeded must-change account's password.
// The next run's global setup re-seeds it, which is what makes the
// suite safely re-runnable.
test.describe('temporary-password flow', () => {
  test('must-change student is forced to #change-password, mismatch rejected, then lands on dashboard', async ({ page }) => {
    const account = byKey.studentMustChange;
    await loginViaUi(page, account);

    await expect(page).toHaveURL(/#change-password$/);
    await expect(page.getByRole('heading', { name: 'Set your new password' })).toBeVisible();

    // Mismatched confirmation is rejected before any API call.
    await page.getByLabel('Temporary password', { exact: true }).fill(account.password);
    await page.getByLabel('New password', { exact: true }).fill(account.changedPassword);
    await page.getByLabel('Confirm new password', { exact: true }).fill('E2eDifferent!2026');
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByRole('alert')).toContainText('The new passwords do not match.');

    // Correcting the confirmation saves and clears the forced-change gate.
    await page.getByLabel('Confirm new password', { exact: true }).fill(account.changedPassword);
    await page.getByRole('button', { name: 'Save new password' }).click();

    await expect(page).toHaveURL(/#dashboard$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /welcome back, e2e must change student/i })).toBeVisible();
  });
});
