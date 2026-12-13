import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, request as apiRequest } from '@playwright/test';
import { apiHeaders, e2eTitle, validComplaintBody } from './helpers.js';

const studentState = path.join(path.dirname(fileURLToPath(import.meta.url)), '.auth', 'studentVerified.json');

test.describe('admin casework (storageState session)', () => {
  test('queue UI loads, and the full complaint lifecycle works over the API', async ({ page, baseURL }) => {
    // Arrange: file a complaint as the verified student (separate context,
    // admin session in `page` stays untouched).
    const studentApi = await apiRequest.newContext({ baseURL, storageState: studentState });
    const title = e2eTitle(`admin lifecycle ${Date.now()}`);
    const created = await studentApi.post('/api/complaints', { headers: apiHeaders(), data: validComplaintBody({ title }) });
    expect(created.ok(), await created.text()).toBeTruthy();
    const { complaint } = await created.json();
    expect(complaint.status).toBe('Submitted');
    await studentApi.dispose();

    // Act: admin UI queue renders the portal shell for the admin role.
    await page.goto('/#admin');
    // Header and section both render a "Grievance Queue" heading.
    await expect(page.getByRole('heading', { name: 'Grievance Queue' }).first()).toBeVisible();

    // Admin sees every complaint (list is not owner-scoped for admins).
    const list = await page.request.get('/api/complaints');
    expect(list.ok()).toBeTruthy();
    const { complaints } = await list.json();
    expect(complaints.some((c) => c.id === complaint.id)).toBeTruthy();

    // Reviewers endpoint includes both dummy staff accounts.
    const reviewers = await page.request.get('/api/complaints/reviewers');
    expect(reviewers.ok()).toBeTruthy();
    const reviewerIds = (await reviewers.json()).reviewers.map((r) => r.id);
    expect(reviewerIds).toContain('e2e-admin1');
    expect(reviewerIds).toContain('e2e-super1');

    // Assigning a reviewer moves Submitted -> Under Review.
    const assigned = await page.request.patch(`/api/complaints/${complaint.id}/reviewer`, {
      headers: apiHeaders(),
      data: { reviewerId: 'e2e-admin1' },
    });
    expect(assigned.ok(), await assigned.text()).toBeTruthy();
    await expect(assigned.json()).resolves.toMatchObject({
      complaint: { status: 'Under Review', assignedReviewerName: 'E2E Admin' },
    });

    // Admin response lands in the shared activity timeline.
    const response = await page.request.post(`/api/complaints/${complaint.id}/responses`, {
      headers: apiHeaders(),
      data: { message: '[e2e] Admin response from Playwright. Please stand by.' },
    });
    expect(response.status()).toBe(201);

    // Resolving requires a note; with one it succeeds and stamps resolvedAt.
    const noNote = await page.request.patch(`/api/complaints/${complaint.id}/status`, {
      headers: apiHeaders(),
      data: { status: 'Resolved' },
    });
    expect(noNote.status()).toBe(400);

    const resolved = await page.request.patch(`/api/complaints/${complaint.id}/status`, {
      headers: apiHeaders(),
      data: { status: 'Resolved', statusNote: '[e2e] Resolved by Playwright admin spec.' },
    });
    expect(resolved.ok(), await resolved.text()).toBeTruthy();
    const resolvedBody = await resolved.json();
    expect(resolvedBody.complaint.status).toBe('Resolved');
    expect(resolvedBody.complaint.resolvedAt).toBeTruthy();

    // Closed activity timeline now contains submitted -> assigned -> response -> resolution.
    const activity = await page.request.get(`/api/complaints/${complaint.id}/activity`);
    expect(activity.ok()).toBeTruthy();
    const types = (await activity.json()).activity.map((a) => a.type);
    expect(types).toContain('submitted');
    expect(types).toContain('reviewer_assigned');
    expect(types).toContain('response');
    expect(types).toContain('resolution');
  });

  test('admin cannot file complaints (student-only endpoint)', async ({ page }) => {
    const response = await page.request.post('/api/complaints', { headers: apiHeaders(), data: validComplaintBody() });
    expect(response.status()).toBe(403);
  });
});
