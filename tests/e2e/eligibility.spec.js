import { test, expect } from '@playwright/test';
import { byKey } from './accounts.cjs';
import { apiHeaders, apiLoginContext, loginViaUi, validComplaintBody } from './helpers.js';

/**
 * Filing eligibility is enforced server-side in POST /api/complaints
 * (routes/complaintRoutes.cjs) in this order: submission-blocked ->
 * email not verified -> COR not approved -> intake paused.
 * Each seeded student below isolates exactly one of those branches.
 */
test.describe.serial('complaint filing eligibility gates', () => {
  const cases = [
    ['studentUnverified', /Verify your WMSU email before filing a complaint/],
    ['studentPendingCor', /COR must be approved by an administrator before filing a complaint/],
    ['studentRejectedCor', /COR must be approved by an administrator before filing a complaint/],
    ['studentBlocked', /submission access is currently blocked/],
  ];

  for (const [key, messagePattern] of cases) {
    test(`${key} is rejected with the matching 403`, async ({ browser, baseURL }) => {
      const { context, response } = await apiLoginContext(browser, byKey[key], baseURL);
      expect(response.ok(), `login for ${key} should succeed`).toBeTruthy();

      const filing = await context.request.post('/api/complaints', { headers: apiHeaders(), data: validComplaintBody() });
      expect(filing.status()).toBe(403);
      await expect(filing.json()).resolves.toMatchObject({ message: expect.stringMatching(messagePattern) });
      await context.close();
    });
  }

  test('unverified student sees the verification gate instead of the filing form', async ({ page }) => {
    await loginViaUi(page, byKey.studentUnverified);
    await expect(page).toHaveURL(/#dashboard$/, { timeout: 30_000 });
    await page.getByRole('button', { name: 'Submit Case' }).click();
    await expect(page.getByRole('heading', { name: 'Verify your account before filing' })).toBeVisible();
  });
});
