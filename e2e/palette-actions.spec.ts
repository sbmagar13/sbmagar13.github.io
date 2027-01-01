import { test, expect, type Page, type Route } from '@playwright/test';
import { PAGES_A } from '../src/lib/runbook';

// Two rows the palette adds itself: one runs the runbook's five checks,
// one copies the docker command. The runbook's sources are routed to the
// same fixtures runbook.spec.ts uses, so the run resolves the same way
// every time; the clipboard is read where the browser lets a test grant it.

const REPO = 'https://github.com/sbmagar13/sbmagar13.github.io';
const IMAGE = 'ghcr.io/sbmagar13/sagarbudhathoki.com';

const FASTLY_HEADERS = {
  'x-served-by': 'cache-fra-eddf8230100-FRA',
  'x-cache': 'HIT',
  'x-cache-hits': '3',
  age: '240',
  'x-timer': 'S1798682891.429478,VS0,VE1',
  'x-github-edge-region': 'westeurope',
  'x-fastly-request-id': 'aec59a957fb99e2c93409279a59ef4937e2e6f87',
  'x-github-request-id': '8806:3A5E91:1DCFC1:222FDF:6B35B90A',
  via: '1.1 varnish',
  server: 'GitHub.com',
};

const doh = JSON.stringify({
  Status: 0,
  TC: false,
  RD: true,
  RA: true,
  AD: false,
  CD: false,
  Question: [{ name: 'sagarbudhathoki.com.', type: 1 }],
  Answer: PAGES_A.map((data) => ({ name: 'sagarbudhathoki.com.', type: 1, TTL: 3600, data })),
});

const json = (body: string, status = 200) => (r: Route) => r.fulfill({ status, contentType: 'application/json', body });

// Every public place the runbook reads, answered healthy. The static
// server behind the tests adds no Fastly headers, so the edge is faked by
// answering the page's one HEAD request ourselves.
async function healthy(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const iso = (secondsAgo: number) => new Date((now - secondsAgo) * 1000).toISOString();
  const points = Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 900, 200, 100 + (i % 7) * 5, 240]);
  const log = { v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [] };
  const run = {
    id: 998,
    run_number: 998,
    status: 'completed',
    conclusion: 'success',
    run_started_at: iso(7200),
    created_at: iso(7205),
    updated_at: iso(7200 - 270),
    head_sha: '1111111aaaaaaa1111111aaaaaaa1111111aaaaa',
    html_url: `${REPO}/actions/runs/998`,
    head_commit: { message: 'Yesterday', timestamp: iso(7240) },
  };
  await page.route('https://cloudflare-dns.com/**', json(doh));
  await page.route('https://dns.google/**', json(doh));
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      if (route.request().method() === 'HEAD') {
        await route.fulfill({ status: 200, headers: FASTLY_HEADERS });
        return;
      }
      await route.continue();
    },
  );
  await page.route('https://api.github.com/**', (r) => {
    const u = r.request().url();
    const body = u.includes('/workflows/deploy.yml/runs') ? JSON.stringify({ workflow_runs: [run] }) : u.includes('/issues') ? '[]' : '{}';
    return r.fulfill({ status: 200, contentType: 'application/json', body });
  });
  await page.route('https://raw.githubusercontent.com/**', json(JSON.stringify(log)));
  await page.route('https://www.githubstatus.com/**', (r) => {
    const u = r.request().url();
    const body = u.includes('components')
      ? JSON.stringify({ components: ['Git Operations', 'API Requests', 'Issues', 'Pages', 'Actions', 'Packages'].map((name) => ({ name, status: 'operational' })) })
      : JSON.stringify({ page: { updated_at: iso(60) }, status: { indicator: 'none', description: 'All Systems Operational' } });
    return r.fulfill({ status: 200, contentType: 'application/json', body });
  });
}

// The index is fetched when the box first opens; on a cold server that
// file takes a moment, so the first row gets the same budget as the run.
const INDEX_MS = 25_000;

async function openPalette(page: Page, query: string) {
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox');
  await expect(box).toBeVisible();
  await box.fill(query);
}

// The ranking is the site's business; walk down to the row, then Enter.
async function moveTo(page: Page, row: ReturnType<Page['getByRole']>) {
  const options = page.getByRole('option');
  const texts = await options.allTextContents();
  const want = await row.first().textContent();
  const index = texts.findIndex((t) => t === want);
  for (let i = 0; i < Math.max(0, index); i++) await page.keyboard.press('ArrowDown');
  await expect(row.first()).toHaveAttribute('aria-selected', 'true');
}

test.describe('palette actions', () => {
  test.use({ serviceWorkers: 'block' });

  test('Run the runbook checks lands on /runbook/ and the checks run on their own', async ({ page }) => {
    await healthy(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    await openPalette(page, 'runbook');
    const row = page.getByRole('option').filter({ hasText: 'Run the runbook checks' });
    await expect(row).toBeVisible({ timeout: INDEX_MS });
    await expect(row).toContainText('DNS, the edge, the last deploy, the probe, GitHub, from this browser, in order.');
    await moveTo(page, row);
    await page.keyboard.press('Enter');

    // The query that started the run is dropped once it has, so a reload
    // does not run the checks again.
    await expect(page).toHaveURL(/\/runbook\/$/);
    await expect(page.getByRole('heading', { level: 1, name: /If this site is down/ })).toBeVisible();
    const summary = page.getByTestId('runbook-summary');
    await expect(summary).not.toHaveAttribute('data-verdict', 'pending', { timeout: 25_000 });
    await expect(summary).toHaveAttribute('data-verdict', 'ok');
    await expect(summary).toContainText('Everything that can be checked from here checks out.');
  });

  test('Copy the docker command puts the image on the clipboard', async ({ page, context }) => {
    // Clipboard permissions are a Chromium thing; where granting them
    // throws (WebKit, Firefox) the row is only asserted to say Copied.
    let granted = true;
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    } catch {
      granted = false;
    }
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    await openPalette(page, 'docker');
    const row = page.getByRole('option').filter({ hasText: 'Copy the docker command' });
    await expect(row).toBeVisible({ timeout: INDEX_MS });
    await expect(row).toContainText(`docker run --rm -p 8080:8080 ${IMAGE}, to the clipboard.`);
    await row.click();
    // The palette's own status line; the stamp toast host is a status too.
    await expect(page.getByRole('dialog', { name: 'Search this site' }).getByRole('status')).toHaveText('Copied.');
    if (!granted) return;
    await expect(page.evaluate(() => navigator.clipboard.readText())).resolves.toContain(IMAGE);
  });
});
