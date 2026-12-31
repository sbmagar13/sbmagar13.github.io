import { test, expect, type Page, type Route } from '@playwright/test';
import { PAGES_A, judgeDns, overall, type CheckResult } from '../src/lib/runbook';

// /runbook: five checks that run in the browser against public places.
// Every one of those places is routed to a fixture here, so the tests are
// about the judgement and the page, not about the network. The static
// server behind the tests adds no Fastly headers, so the edge is faked by
// answering the page's one HEAD request ourselves, as the trace spec does.

const REPO = 'https://github.com/sbmagar13/sbmagar13.github.io';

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

const doh = (addresses: string[]) =>
  JSON.stringify({
    Status: 0,
    TC: false,
    RD: true,
    RA: true,
    AD: false,
    CD: false,
    Question: [{ name: 'sagarbudhathoki.com.', type: 1 }],
    Answer: addresses.map((data) => ({ name: 'sagarbudhathoki.com.', type: 1, TTL: 3600, data })),
  });

const json = (body: string, status = 200) => (r: Route) => r.fulfill({ status, contentType: 'application/json', body });

// The clock the fixtures are built on; every test builds its own so the
// probe's last point is always fresh.
function fixtures() {
  const now = Math.floor(Date.now() / 1000);
  const iso = (secondsAgo: number) => new Date((now - secondsAgo) * 1000).toISOString();
  const points = Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 900, 200, 100 + (i % 7) * 5, 240]);
  const log = { v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [] as unknown[] };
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
  const incident = (n: number, openedAgo: number, closedAgo: number | null) => ({
    number: n,
    title: `Probe failed: / 503 (${iso(openedAgo).slice(11, 16)} UTC)`,
    created_at: iso(openedAgo),
    closed_at: closedAgo === null ? null : iso(closedAgo),
    html_url: `${REPO}/issues/${n}`,
    labels: [{ name: 'incident' }],
  });
  const status = JSON.stringify({ page: { updated_at: iso(60) }, status: { indicator: 'none', description: 'All Systems Operational' } });
  const components = JSON.stringify({
    components: ['Git Operations', 'API Requests', 'Issues', 'Pages', 'Actions', 'Packages'].map((name) => ({ name, status: 'operational' })),
  });
  return { now, iso, points, log, run, incident, status, components };
}

// The GitHub API, dispatched on the URL: the deploy log and the issue list.
const api = (runs: unknown[], issues: unknown[]) => (r: Route) => {
  const u = r.request().url();
  const body = u.includes('/workflows/deploy.yml/runs') ? JSON.stringify({ workflow_runs: runs }) : u.includes('/issues') ? JSON.stringify(issues) : '{}';
  return r.fulfill({ status: 200, contentType: 'application/json', body });
};

// Answer the page's HEAD for the home page with the given headers; every
// other request for / goes on to the real static server.
async function fakeEdge(page: Page, headers: Record<string, string>) {
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      if (route.request().method() === 'HEAD') {
        await route.fulfill({ status: 200, headers });
        return;
      }
      await route.continue();
    },
  );
}

async function healthy(page: Page, f: ReturnType<typeof fixtures>) {
  await page.route('https://cloudflare-dns.com/**', json(doh([...PAGES_A])));
  await page.route('https://dns.google/**', json(doh([...PAGES_A])));
  await fakeEdge(page, FASTLY_HEADERS);
  await page.route('https://api.github.com/**', api([f.run], []));
  await page.route('https://raw.githubusercontent.com/**', json(JSON.stringify(f.log)));
  await page.route('https://www.githubstatus.com/**', (r) => {
    const u = r.request().url();
    return r.fulfill({ status: 200, contentType: 'application/json', body: u.includes('components') ? f.components : f.status });
  });
}

const IDS = ['dns', 'edge', 'deploy', 'probe', 'github'] as const;

test.describe('runbook', () => {
  test.use({ serviceWorkers: 'block' });

  test('Run all with everything healthy: five ok rows and a summary that says so', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/runbook/');
    await expect(page.getByRole('heading', { level: 1, name: /If this site is down/ })).toBeVisible();
    const checks = page.getByTestId('runbook-checks');
    await expect(checks.getByRole('listitem')).toHaveCount(5);
    for (const id of IDS) await expect(page.getByTestId(`runbook-check-${id}`)).toHaveAttribute('data-verdict', 'pending');
    await expect(page.getByTestId('runbook-summary')).toContainText('Not run yet');

    await page.getByRole('button', { name: 'Run all checks' }).click();
    for (const id of IDS) await expect(page.getByTestId(`runbook-check-${id}`)).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    const summary = page.getByTestId('runbook-summary');
    await expect(summary).toHaveAttribute('data-verdict', 'ok');
    await expect(summary).toContainText('Everything that can be checked from here checks out.');

    await expect(page.getByTestId('runbook-check-dns')).toContainText('185.199.108.153');
    await expect(page.getByTestId('runbook-check-dns')).toContainText('answered by Cloudflare');
    await expect(page.getByTestId('runbook-check-edge')).toContainText('Frankfurt (FRA)');
    await expect(page.getByTestId('runbook-check-edge')).toContainText('aec59a957fb99e2c93409279a59ef4937e2e6f87');
    await expect(page.getByTestId('runbook-check-deploy')).toContainText('1111111');
    await expect(page.getByTestId('runbook-check-probe')).toContainText('100% (200 of 200 probes up)');
    await expect(page.getByTestId('runbook-check-github')).toContainText('Pages: operational');
    // Every row's pill is a word, not a colour.
    for (const id of IDS) await expect(page.getByTestId(`runbook-check-${id}`).getByTestId('runbook-pill')).toHaveText('ok');
  });

  test('DNS pointing somewhere else: the dns row needs a look and names the address', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    const stray = doh([...PAGES_A.slice(0, 3), '1.2.3.4']);
    await page.route('https://cloudflare-dns.com/**', json(stray));
    await page.route('https://dns.google/**', json(stray));
    await page.goto('/runbook/');
    await page.getByRole('button', { name: 'Run all checks' }).click();
    const dns = page.getByTestId('runbook-check-dns');
    await expect(dns).toHaveAttribute('data-verdict', 'warn', { timeout: 15_000 });
    await expect(dns).toContainText('1.2.3.4');
    await expect(dns).toContainText('needs a look');
    await expect(page.getByTestId('runbook-check-github')).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    const summary = page.getByTestId('runbook-summary');
    await expect(summary).toHaveAttribute('data-verdict', 'warn');
    await expect(summary).toContainText('One thing needs a look: DNS points somewhere else.');
  });

  test('the probe says down and an incident is open: the probe row fails and links the issue', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    const downLog = { ...f.log, points: [...f.points.slice(0, -1), [f.now, 503, 0, 0]], fails: [[f.now, '/', 503]] };
    await page.route('https://raw.githubusercontent.com/**', json(JSON.stringify(downLog)));
    await page.route('https://api.github.com/**', api([f.run], [f.incident(9, 600, null), f.incident(7, 3 * 86_400, 3 * 86_400 - 1800)]));
    await page.goto('/runbook/');
    await page.getByRole('button', { name: 'Run all checks' }).click();
    const probe = page.getByTestId('runbook-check-probe');
    await expect(probe).toHaveAttribute('data-verdict', 'fail', { timeout: 15_000 });
    await expect(probe).toContainText('said down');
    await expect(probe).toContainText('503');
    await expect(probe).toContainText('failing');
    await expect(probe.getByRole('link', { name: 'incident #9' })).toHaveAttribute('href', `${REPO}/issues/9`);
    await expect(page.getByTestId('runbook-check-github')).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    const summary = page.getByTestId('runbook-summary');
    await expect(summary).toHaveAttribute('data-verdict', 'fail');
    await expect(summary).toContainText('This looks like a real outage: the probe says down.');
  });

  test('resolvers blocked and the API rate limited: two rows could not check, and the prose is still there', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.route('https://cloudflare-dns.com/**', (r) => r.abort());
    await page.route('https://dns.google/**', (r) => r.abort());
    await page.route('https://api.github.com/**', json('{"message":"API rate limit exceeded"}', 403));
    await page.goto('/runbook/');
    await page.getByRole('button', { name: 'Run all checks' }).click();
    const dns = page.getByTestId('runbook-check-dns');
    await expect(dns).toHaveAttribute('data-verdict', 'skip', { timeout: 15_000 });
    await expect(dns).toContainText('could not check');
    await expect(dns).toContainText('may be blocked on this network');
    const deploy = page.getByTestId('runbook-check-deploy');
    await expect(deploy).toHaveAttribute('data-verdict', 'skip', { timeout: 15_000 });
    await expect(deploy).toContainText('rate limit');
    await expect(deploy.getByRole('link', { name: 'The Actions page' })).toHaveAttribute('href', `${REPO}/actions`);
    await expect(page.getByTestId('runbook-check-github')).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    const summary = page.getByTestId('runbook-summary');
    await expect(summary).toHaveAttribute('data-verdict', 'ok');
    await expect(summary).toContainText('Two checks could not run.');
    await expect(page.getByRole('heading', { level: 3, name: 'The deploy failed' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'DNS is wrong' })).toBeVisible();
    await expect(page.getByText('gh run rerun <run-id>')).toBeVisible();
  });

  test('one check can be run on its own', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/runbook/');
    await page.getByRole('button', { name: 'Run the Is the edge answering? check' }).click();
    await expect(page.getByTestId('runbook-check-edge')).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    await expect(page.getByTestId('runbook-check-dns')).toHaveAttribute('data-verdict', 'pending');
  });

  test('mobile: the page has no horizontal scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/runbook/');
    await page.getByRole('button', { name: 'Run all checks' }).click();
    await expect(page.getByTestId('runbook-check-github')).toHaveAttribute('data-verdict', 'ok', { timeout: 15_000 });
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});

test.describe('judgeDns', () => {
  test('four GitHub Pages addresses are ok', () => {
    const r = judgeDns(
      PAGES_A.map((data) => ({ data, ttl: 3600 })),
      0,
      'Cloudflare',
    );
    expect(r.verdict).toBe('ok');
    expect(r.summary).toContain('points at GitHub Pages');
    expect(r.evidence).toContain('A  185.199.111.153  ttl 3600 s');
    expect(r.evidence).toContain('answered by Cloudflare');
  });

  test('a stray address is a warning that names it', () => {
    const r = judgeDns([{ data: '185.199.108.153', ttl: 60 }, { data: '1.2.3.4', ttl: 60 }], 0, 'Google');
    expect(r.verdict).toBe('warn');
    expect(r.summary).toContain('1.2.3.4');
  });

  test('NXDOMAIN fails, no records fails, no resolver skips', () => {
    expect(judgeDns([], 3, 'Cloudflare').verdict).toBe('fail');
    expect(judgeDns([], 0, 'Cloudflare').verdict).toBe('fail');
    const skip = judgeDns([], null, null);
    expect(skip.verdict).toBe('skip');
    expect(skip.summary).toContain('blocked on this network');
  });
});

test.describe('overall', () => {
  const r = (id: CheckResult['id'], verdict: CheckResult['verdict']): CheckResult => ({ id, verdict, summary: '', evidence: [] });

  test('all ok checks out; skips are counted', () => {
    expect(overall(IDS.map((id) => r(id, 'ok')))).toEqual({ verdict: 'ok', sentence: 'Everything that can be checked from here checks out.' });
    const two = overall([r('dns', 'skip'), r('edge', 'ok'), r('deploy', 'skip'), r('probe', 'ok'), r('github', 'ok')]);
    expect(two.verdict).toBe('ok');
    expect(two.sentence).toBe('Everything that can be checked from here checks out. Two checks could not run.');
  });

  test('a fail outranks a warn, and the phrases are listed', () => {
    const one = overall([r('dns', 'ok'), r('edge', 'ok'), r('deploy', 'warn'), r('probe', 'ok'), r('github', 'ok')]);
    expect(one).toEqual({ verdict: 'warn', sentence: 'One thing needs a look: a deploy is in flight.' });
    const mixed = overall([r('dns', 'fail'), r('edge', 'fail'), r('deploy', 'warn'), r('probe', 'ok'), r('github', 'ok')]);
    expect(mixed.verdict).toBe('fail');
    expect(mixed.sentence).toBe('This looks like a real outage: DNS does not resolve and the edge is not answering.');
  });

  test('pending and running are pending', () => {
    expect(overall(IDS.map((id) => r(id, 'pending'))).verdict).toBe('pending');
    expect(overall([r('dns', 'ok'), r('edge', 'running'), r('deploy', 'pending'), r('probe', 'pending'), r('github', 'pending')]).sentence).toBe('Running the checks, in order.');
  });
});
