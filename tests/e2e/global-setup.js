import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Runs once before the test run (and before webServer): (re)seeds the
 * throwaway accounts so passwords/flags are in the documented state even
 * if a previous run changed a password or blocked a student. Set
 * E2E_SKIP_SEED=1 to reuse accounts seeded by `npm run e2e:seed`.
 * With E2E_BASE_URL set we never touch a database implicitly.
 */
export default function globalSetup() {
  if (process.env.E2E_BASE_URL) {
    console.log('[e2e] E2E_BASE_URL set - skipping database seeding (seed that DB deliberately if needed).');
    return;
  }
  if (process.env.E2E_SKIP_SEED === '1') {
    console.log('[e2e] E2E_SKIP_SEED=1 - using already-seeded accounts.');
    return;
  }
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'seedE2eAccounts.cjs')], {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, CAMPUSCARE_E2E_SEED: '1' },
  });
  if (result.status !== 0) {
    throw new Error(
      'Seeding throwaway E2E accounts failed. Is PostgreSQL reachable (see .env / DATABASE_URL) '
      + 'and has `npm run db:init` been run?',
    );
  }
}
