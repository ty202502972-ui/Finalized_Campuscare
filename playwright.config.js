import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

/**
 * Playwright E2E for CampusCare.
 *
 * Locally this boots BOTH services the app needs (scripts/dev.cjs does the
 * same pair): the Express API (server.cjs) and Vite (which proxies /api).
 * The two ports are pinned and the API port is passed to Vite via
 * API_PORT so the Vite proxy target matches the API we spawned, even if
 * .env sets a different PORT for day-to-day development.
 *
 * A global setup seeds the throwaway accounts (tests/e2e/accounts.cjs)
 * before any test runs; a `setup` project then logs each main role in
 * through the real login form and saves storageState (the HttpOnly
 * session cookie) that the role projects reuse. Run `npm run e2e:clean`
 * afterwards to delete the dummy rows created during the run.
 *
 * To run against an already-running deployment instead, set
 * E2E_BASE_URL (webServer and seeding are then skipped unless you seed
 * that database deliberately with CAMPUSCARE_E2E_SEED=1).
 */

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const externalBaseUrl = process.env.E2E_BASE_URL || '';
const apiPort = Number(process.env.E2E_API_PORT || 5100);
// Deliberately NOT 5173: that is the day-to-day `npm run dev` Vite port, and
// reusing an already-running dev server can serve stale transforms. E2E gets
// its own Vite on 5174 (override with E2E_WEB_PORT).
const webPort = Number(process.env.E2E_WEB_PORT || 5174);
const baseURL = externalBaseUrl || `http://127.0.0.1:${webPort}`;

const storageState = (key) => path.join(rootDir, 'tests', 'e2e', '.auth', `${key}.json`);

// Default: Playwright's bundled Chromium (`npx playwright install chromium`).
// Set E2E_BROWSER_CHANNEL=chrome to reuse a locally installed Google Chrome
// instead of downloading Chromium (useful on slow/blocked networks).
const browserUse = (extra = {}) => ({
  browserName: 'chromium',
  ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}),
  ...extra,
});

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? 'list' : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  globalSetup: './tests/e2e/global-setup.js',
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.js$/,
      use: browserUse(),
    },
    {
      name: 'student-verified',
      testMatch: /student\.spec\.js$/,
      dependencies: ['setup'],
      use: browserUse({ storageState: storageState('studentVerified') }),
    },
    {
      name: 'admin',
      // Negative lookbehind so this does not also match superadmin.spec.js.
      testMatch: /(?<!super)admin\.spec\.js$/,
      dependencies: ['setup'],
      use: browserUse({ storageState: storageState('admin') }),
    },
    {
      name: 'superadmin',
      testMatch: /superadmin\.spec\.js$/,
      dependencies: ['setup'],
      use: browserUse({ storageState: storageState('superadmin') }),
    },
    {
      name: 'anon',
      testMatch: /(auth|eligibility|must-change)\.spec\.js$/,
      use: browserUse(),
    },
  ],
  ...(externalBaseUrl
    ? {}
    : {
      webServer: [
        {
          command: 'node server.cjs',
          url: `http://127.0.0.1:${apiPort}/api/health/live`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { PORT: String(apiPort), API_PORT: String(apiPort) },
        },
        {
          command: `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${webPort} --strictPort`,
          url: `http://127.0.0.1:${webPort}`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { API_PORT: String(apiPort), PORT: String(apiPort) },
        },
      ],
    }),
});
