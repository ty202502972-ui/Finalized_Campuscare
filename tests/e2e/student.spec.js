import { test, expect } from '@playwright/test';
import { apiHeaders, e2eTitle } from './helpers.js';

test.describe('verified student (storageState session)', () => {
  test('dashboard loads the session user and recent grievances panel', async ({ page }) => {
    await page.goto('/#dashboard');
    // Dashboard title-cases the display name ("E2E" -> "E2e"), hence /i.
    await expect(page.getByRole('heading', { name: /welcome back, e2e verified student/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recent Grievances' })).toBeVisible();
  });

  test('can file a grievance end-to-end (form -> confirmation -> My Grievances)', async ({ page }) => {
    const title = e2eTitle(`UI grievance ${Date.now()}`);
    await page.goto('/#dashboard');
    await page.getByRole('button', { name: 'Submit Case' }).click();

    await expect(page.getByRole('heading', { name: 'File a grievance' })).toBeVisible();
    await page.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await page.getByPlaceholder('Briefly describe your concern').fill(title);
    await page.getByPlaceholder('Building, office, or campus area').fill('E2E Test Location');
    await page.getByPlaceholder(/Explain what happened/).fill('[e2e] Created by Playwright student.spec. Safe to delete.');
    await page.getByLabel(/I confirm that the information provided is accurate/).check();

    await page.getByRole('button', { name: 'Submit grievance', exact: true }).click();
    const prompt = page.getByRole('dialog', { name: 'Submit this grievance?' });
    await expect(prompt).toBeVisible();
    await prompt.getByRole('button', { name: 'Submit grievance', exact: true }).click();

    const done = page.getByRole('dialog', { name: 'Grievance Submitted Successfully!' });
    await expect(done).toBeVisible();
    await expect(done.getByText(/CMP-\d{4}-[0-9A-F]{8}/)).toBeVisible();

    await done.getByRole('button', { name: 'View in My Tickets' }).click();
    await expect(page.getByText(title).first()).toBeVisible();
  });

  test('own complaint is withdrawable while Submitted and unassigned (API)', async ({ page }) => {
    const created = await page.request.post('/api/complaints', {
      headers: apiHeaders(),
      data: {
        category: 'Other',
        title: e2eTitle('withdraw-me'),
        description: '[e2e] Playwright withdraw test. Safe to delete.',
        location: '',
        urgency: 1,
        attachment: null,
      },
    });
    expect(created.ok()).toBeTruthy();
    const { complaint } = await created.json();
    expect(complaint.status).toBe('Submitted');

    const withdrawn = await page.request.delete(`/api/complaints/${complaint.id}`, { headers: apiHeaders() });
    expect(withdrawn.ok()).toBeTruthy();
    await expect(withdrawn.json()).resolves.toMatchObject({ complaint: { status: 'Withdrawn' } });
  });

  test('student cannot use admin-only complaint transitions (403)', async ({ page }) => {
    const list = await page.request.get('/api/complaints');
    expect(list.ok()).toBeTruthy();
    const { complaints } = await list.json();
    const target = complaints.find((c) => c.title.startsWith('[e2e]'));
    test.skip(!target, 'no e2e complaint available in list');
    const response = await page.request.patch(`/api/complaints/${target.id}/status`, {
      headers: apiHeaders(),
      data: { status: 'In Progress' },
    });
    expect(response.status()).toBe(403);
  });
});
