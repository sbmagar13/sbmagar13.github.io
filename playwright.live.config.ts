import { defineConfig, devices } from '@playwright/test';

// The journeys, against the live site. No web server: the site under test
// is whatever SITE names (sagarbudhathoki.com by default), reached over the
// public internet from wherever this runs, usually a GitHub-hosted runner
// on another continent from the CDN node that answers it. The timeouts are
// generous for that reason, and one retry inside the run means a single
// dropped connection does not file an incident. scripts/journeys.mjs reads
// the JSON report from JOURNEYS_REPORT.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'journeys.spec.ts',
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  retries: 1,
  workers: 2,
  // Traces and videos are off, so this only ever holds Playwright's own
  // bookkeeping; kept out of test-results/, which belongs to the main suite.
  outputDir: 'node_modules/.scratch/journeys-results',
  use: {
    baseURL: process.env.SITE || 'https://sagarbudhathoki.com',
    trace: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'live',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  reporter: [['json', { outputFile: process.env.JOURNEYS_REPORT || 'node_modules/.scratch/journeys-report.json' }], ['line']],
});
