import { test, expect, type Page, type Route } from '@playwright/test';
import { parseEdge } from '../src/lib/trace';
import { buildNodes, summary, type SystemInput, type SystemNode } from '../src/lib/system';

// /system: twelve parts of the site, each with a state read in the
// browser from public places. Every one of those places is routed to a
// fixture here, so the tests are about the model and the page, not the
// network. The static server behind the tests adds no Fastly headers, so
// the edge is faked by answering the page's one HEAD request ourselves,
// as the trace and runbook specs do.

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
  const inFlight = {
    id: 999,
    run_number: 999,
    status: 'in_progress',
    conclusion: null,
    run_started_at: iso(120),
    created_at: iso(125),
    updated_at: iso(60),
    head_sha: '2222222bbbbbbb2222222bbbbbbb2222222bbbbb',
    html_url: `${REPO}/actions/runs/999`,
    head_commit: { message: 'Right now', timestamp: iso(180) },
  };
  const incident = (n: number, openedAgo: number, closedAgo: number | null) => ({
    number: n,
    title: `Probe failed: / 503 (${iso(openedAgo).slice(11, 16)} UTC)`,
    created_at: iso(openedAgo),
    closed_at: closedAgo === null ? null : iso(closedAgo),
    html_url: `${REPO}/issues/${n}`,
    labels: [{ name: 'incident' }],
  });
  const quality = {
    v: 1,
    runs: [
      {
        sha: run.head_sha,
        at: iso(7200 - 400),
        lighthouse: {
          '/': { perf: 93, a11y: 100, bp: 100, seo: 100, fcp: 1790, lcp: 2919, tbt: 100, cls: 0.004 },
          '/status/': { perf: 90, a11y: 100, bp: 100, seo: 100, fcp: 1700, lcp: 2800, tbt: 90, cls: 0 },
        },
        axe: { pages: 61, failed: 0, violations: { critical: 0, serious: 0, moderate: 0, minor: 0 }, items: [] },
      },
    ],
  };
  const status = JSON.stringify({ page: { updated_at: iso(60) }, status: { indicator: 'none', description: 'All Systems Operational' } });
  const components = JSON.stringify({
    components: ['Git Operations', 'API Requests', 'Issues', 'Pages', 'Actions', 'Packages'].map((name) => ({ name, status: 'operational' })),
  });
  return { now, iso, points, log, run, inFlight, incident, quality, status, components };
}

// The GitHub API, dispatched on the URL: the deploy log and the issue list.
const api = (runs: unknown[], issues: unknown[]) => (r: Route) => {
  const u = r.request().url();
  const body = u.includes('/workflows/deploy.yml/runs') ? JSON.stringify({ workflow_runs: runs }) : u.includes('/issues') ? JSON.stringify(issues) : '{}';
  return r.fulfill({ status: 200, contentType: 'application/json', body });
};

// The raw files on the two branches, dispatched on the URL.
const raw = (probes: unknown, quality: unknown) => (r: Route) => {
  const u = r.request().url();
  const body = u.includes('probes.json') ? JSON.stringify(probes) : u.includes('quality.json') ? JSON.stringify(quality) : '{}';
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
  await fakeEdge(page, FASTLY_HEADERS);
  await page.route('https://api.github.com/**', api([f.run], []));
  await page.route('https://raw.githubusercontent.com/**', raw(f.log, f.quality));
  await page.route('https://www.githubstatus.com/**', (r) => {
    const u = r.request().url();
    return r.fulfill({ status: 200, contentType: 'application/json', body: u.includes('components') ? f.components : f.status });
  });
}

const IDS = ['you', 'edge', 'pages', 'main', 'deploy', 'image', 'probe', 'status-branch', 'incidents', 'quality', 'github', 'status-page'] as const;

const node = (page: Page, id: (typeof IDS)[number]) => page.getByTestId(`system-node-${id}`);

test.describe('system', () => {
  test.use({ serviceWorkers: 'block' });

  test('everything healthy: twelve lit nodes, the summary says so, the notes carry the fixture', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/system/');
    await expect(page.getByRole('heading', { level: 1, name: /How this site runs/ })).toBeVisible();
    for (const id of IDS) await expect(node(page, id)).not.toHaveAttribute('data-state', 'pending', { timeout: 15_000 });
    for (const id of ['edge', 'probe', 'deploy', 'incidents'] as const) await expect(node(page, id)).toHaveAttribute('data-state', 'ok');
    await expect(node(page, 'github')).toHaveAttribute('data-state', 'ok');
    await expect(node(page, 'quality')).toHaveAttribute('data-state', 'ok');
    const summaryLine = page.getByTestId('system-summary');
    await expect(summaryLine).toHaveAttribute('data-state', 'ok');
    await expect(summaryLine).toHaveText('Everything is up.');

    await expect(node(page, 'edge')).toContainText('Frankfurt (FRA)');
    await expect(node(page, 'edge')).toContainText('a cache hit');
    await expect(node(page, 'pages')).toContainText('westeurope');
    await expect(node(page, 'main')).toContainText('1111111');
    await expect(node(page, 'main')).toContainText('Yesterday');
    await expect(node(page, 'deploy')).toContainText('last deploy 2 h ago, 4 min 30 s');
    await expect(node(page, 'image')).toContainText('ghcr.io/sbmagar13/sagarbudhathoki.com:1111111');
    await expect(node(page, 'probe')).toContainText(/last probe just now, up, \d+ ms/);
    await expect(node(page, 'status-branch')).toContainText('200 probes in the window, 100% over thirty days');
    await expect(node(page, 'incidents')).toContainText('none open, none on record');
    await expect(node(page, 'quality')).toContainText('home perf 93, axe 0 findings across 61 pages');
    await expect(node(page, 'github')).toContainText('All Systems Operational');
    await expect(node(page, 'you')).toContainText('no service worker in control');
    // Every pill is a word, not a colour.
    for (const id of IDS) await expect(node(page, id).locator('[data-state]').first()).toHaveText(/ok|deploying|needs a look|down|not read/);
    // The links are there and labelled.
    await expect(node(page, 'deploy').getByRole('link')).toHaveAttribute('href', `${REPO}/actions/workflows/deploy.yml`);
    await expect(node(page, 'image').getByRole('link')).toHaveAttribute('href', /\/run\/?$/);
    await expect(page.getByTestId('system-diagram')).toHaveAttribute('role', 'img');
  });

  test('a deploy in flight: the deploy node is busy and the summary says deploying now', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.route('https://api.github.com/**', api([f.inFlight, f.run], []));
    await page.goto('/system/');
    const deploy = node(page, 'deploy');
    await expect(deploy).toHaveAttribute('data-state', 'busy', { timeout: 15_000 });
    await expect(deploy).toContainText(/deploying 2222222, started \d+ min ago/);
    await expect(node(page, 'main')).toContainText('2222222');
    const summaryLine = page.getByTestId('system-summary');
    await expect(summaryLine).toHaveAttribute('data-state', 'busy');
    await expect(summaryLine).toHaveText('Deploying now.');
    // The deploy edges carry the moving dash only now.
    await expect(page.locator('[data-testid="system-diagram"] [data-flow="deploy"][data-live]')).toHaveCount(4);
  });

  test('the probe says down and an incident is open: both nodes are down and the summary says so', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    const downLog = { ...f.log, points: [...f.points.slice(0, -1), [f.now, 503, 0, 0]], fails: [[f.now, '/', 503]] };
    await page.route('https://raw.githubusercontent.com/**', raw(downLog, f.quality));
    await page.route('https://api.github.com/**', api([f.run], [f.incident(9, 600, null), f.incident(7, 3 * 86_400, 3 * 86_400 - 1800)]));
    await page.goto('/system/');
    const probe = node(page, 'probe');
    await expect(probe).toHaveAttribute('data-state', 'down', { timeout: 15_000 });
    await expect(probe).toContainText('last probe just now, down, a 503');
    const incidents = node(page, 'incidents');
    await expect(incidents).toHaveAttribute('data-state', 'down', { timeout: 15_000 });
    await expect(incidents).toContainText(/#9 open, 10 min \d+ s so far/);
    await expect(node(page, 'status-branch')).toHaveAttribute('data-state', 'ok');
    const summaryLine = page.getByTestId('system-summary');
    await expect(summaryLine).toHaveAttribute('data-state', 'down');
    await expect(summaryLine).toHaveText('Something is down: the probe says down and an incident is open.');
  });

  test('the API says 403 and the raw log 404s: four nodes could not be read, and every node still renders', async ({ page }) => {
    const f = fixtures();
    await healthy(page, f);
    await page.route('https://api.github.com/**', json('{"message":"API rate limit exceeded"}', 403));
    await page.route('https://raw.githubusercontent.com/**', json('404: Not Found', 404));
    await page.goto('/system/');
    for (const id of ['deploy', 'probe', 'status-branch', 'incidents'] as const) {
      const n = node(page, id);
      await expect(n).toHaveAttribute('data-state', 'unknown', { timeout: 15_000 });
      await expect(n).toContainText('could not be read');
    }
    for (const id of IDS) await expect(node(page, id)).toBeAttached();
    await expect(node(page, 'quality')).toHaveAttribute('data-state', 'unknown');
    await expect(node(page, 'edge')).toHaveAttribute('data-state', 'ok');
    await expect(node(page, 'github')).toHaveAttribute('data-state', 'ok');
    // The snapshot still names the commit and the image.
    await expect(node(page, 'main')).toHaveAttribute('data-state', 'ok');
    await expect(node(page, 'image')).toHaveAttribute('data-state', 'ok');
    await expect(node(page, 'image')).toContainText('ghcr.io/sbmagar13/sagarbudhathoki.com:');
    const summaryLine = page.getByTestId('system-summary');
    await expect(summaryLine).toHaveAttribute('data-state', 'ok');
    await expect(summaryLine).toHaveText('Everything that could be read is up. Five parts could not be read.');
  });

  test('the power-on: twelve lit groups in the diagram, the summary underlined, and the same under reduced motion', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the diagram is hidden on phones');
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/system/');
    for (const id of IDS) await expect(node(page, id)).not.toHaveAttribute('data-state', 'pending', { timeout: 15_000 });
    const diagram = page.getByTestId('system-diagram');
    await expect(diagram.locator('g[data-node][data-lit]')).toHaveCount(12);
    await expect(diagram.locator('g[data-node]:not([data-lit])')).toHaveCount(0);
    // The request flows once its ends have answered; the deploy edges stay still.
    await expect(diagram.locator('[data-flow="request"][data-live]')).toHaveCount(2);
    await expect(diagram.locator('[data-flow="deploy"][data-live]')).toHaveCount(0);
    await expect(page.getByTestId('system-summary')).toHaveAttribute('data-done', '');
    for (const id of IDS) await expect(node(page, id)).toHaveAttribute('data-lit', '');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/system/');
    for (const id of IDS) await expect(node(page, id)).not.toHaveAttribute('data-state', 'pending', { timeout: 15_000 });
    await expect(diagram.locator('g[data-node][data-lit]')).toHaveCount(12);
    await expect(page.getByTestId('system-summary')).toHaveText('Everything is up.');
    await expect(page.getByTestId('system-summary')).toHaveAttribute('data-done', '');
  });

  test('mobile: the diagram is hidden, the list is there, and nothing scrolls sideways', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    const f = fixtures();
    await healthy(page, f);
    await page.goto('/system/');
    await expect(node(page, 'github')).toHaveAttribute('data-state', 'ok', { timeout: 15_000 });
    await expect(page.getByTestId('system-diagram')).toBeHidden();
    await expect(page.getByTestId('system-nodes')).toBeVisible();
    for (const id of IDS) await expect(node(page, id)).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});

// ---- the pure model -----------------------------------------------------------------

const NOW = Date.parse('2026-12-31T12:00:00Z');

const snapshot = {
  deploys: [
    {
      id: 1,
      n: 1,
      ok: true,
      started: '2026-12-31T10:00:00Z',
      done: '2026-12-31T10:04:00Z',
      commit: '2026-12-31T09:59:00Z',
      sha: 'abcdef0123456789abcdef0123456789abcdef01',
      msg: 'Snapshot commit',
      url: `${REPO}/actions/runs/1`,
    },
  ],
  probe: { interval: 900, at: Math.floor(NOW / 1000) - 600, code: 200, ttfb: 150, total: 160, probes: 40, ok: 40 },
  build: { sha: 'abcdef0123456789abcdef0123456789abcdef01' },
  generatedAt: '2026-12-31T11:00:00Z',
};

const nothingYet: SystemInput = {
  now: NOW,
  snapshot,
  visitor: null,
  edge: undefined,
  runs: undefined,
  probe: undefined,
  incidents: undefined,
  quality: undefined,
  upstream: undefined,
};

const edgeFrom = (headers: Record<string, string>) => parseEdge((name) => headers[name.toLowerCase()] ?? null);

test.describe('buildNodes', () => {
  test('before anything is read, the snapshot lights the deploy side and the rest is pending', () => {
    const nodes = buildNodes(nothingYet);
    expect(nodes.map((n) => n.id)).toEqual(['you', 'edge', 'pages', 'main', 'deploy', 'image', 'quality', 'probe', 'status-branch', 'incidents', 'status-page', 'github']);
    const by = Object.fromEntries(nodes.map((n) => [n.id, n])) as Record<string, SystemNode>;
    expect(by.you.state).toBe('pending');
    expect(by.edge.state).toBe('pending');
    expect(by.main.state).toBe('ok');
    expect(by.main.note).toBe('abcdef0 Snapshot commit, as of the last build');
    expect(by.deploy.state).toBe('ok');
    expect(by.deploy.note).toBe('last deploy 2 h ago, 4 min 0 s, as of the last build');
    expect(by.image.note).toBe('ghcr.io/sbmagar13/sagarbudhathoki.com:abcdef0');
    expect(by.probe.state).toBe('ok');
    expect(by.probe.note).toBe('last probe 10 min ago, up, 150 ms, as of the last build');
    expect(by['status-branch'].note).toBe('40 probes in the window, 100% over thirty days, as of the last build');
    expect(by.incidents.state).toBe('pending');
    expect(by['status-page'].state).toBe('ok');
    expect(by.github.href).toBe('https://www.githubstatus.com/');
    expect(by.image.external).toBe(false);
    expect(by.deploy.external).toBe(true);
  });

  test('the edge: a hit at Frankfurt is ok and names it, a local copy needs a look, no answer is down', () => {
    const fra = buildNodes({ ...nothingYet, edge: { status: 200, edge: edgeFrom(FASTLY_HEADERS) } });
    expect(fra.find((n) => n.id === 'edge')).toMatchObject({ state: 'ok', note: 'Frankfurt (FRA), a cache hit' });
    expect(fra.find((n) => n.id === 'pages')).toMatchObject({ state: 'ok', note: 'answered 200 from Netherlands (westeurope)' });
    const local = buildNodes({ ...nothingYet, edge: { status: 200, edge: edgeFrom({ server: 'serve' }) } });
    expect(local.find((n) => n.id === 'edge')).toMatchObject({ state: 'warn', note: 'not through the edge, a local copy' });
    expect(local.find((n) => n.id === 'pages')?.state).toBe('ok');
    const gone = buildNodes({ ...nothingYet, edge: { status: null, edge: null } });
    expect(gone.find((n) => n.id === 'edge')?.state).toBe('down');
    expect(gone.find((n) => n.id === 'pages')?.state).toBe('unknown');
    const five = buildNodes({ ...nothingYet, edge: { status: 503, edge: edgeFrom(FASTLY_HEADERS) } });
    expect(five.find((n) => n.id === 'edge')).toMatchObject({ state: 'down', note: 'answered 503 for the home page, not 200' });
  });

  test('the probe: fresh and up is ok, stale is a warning, a failed point is down, missing or unreadable is unknown', () => {
    const sec = Math.floor(NOW / 1000);
    const log = (lastAgo: number, code: number) => ({
      v: 1,
      interval: 900,
      from: 'a runner',
      paths: ['/'],
      // The earlier point always sits before the latest one; availability
      // sorts by time, so the latest must be the newest.
      points: [
        [sec - lastAgo - 1800, 200, 120, 300],
        [sec - lastAgo, code, code === 200 ? 130 : 0, 0],
      ] as [number, number, number, number][],
      fails: [],
    });
    const fresh = buildNodes({ ...nothingYet, probe: log(300, 200) });
    expect(fresh.find((n) => n.id === 'probe')).toMatchObject({ state: 'ok', note: 'last probe 5 min ago, up, 130 ms' });
    expect(fresh.find((n) => n.id === 'status-branch')).toMatchObject({ state: 'ok', note: '2 probes in the window, 100% over thirty days' });
    const late = buildNodes({ ...nothingYet, probe: log(40 * 60, 200) });
    expect(late.find((n) => n.id === 'probe')).toMatchObject({ state: 'warn', note: 'last probe 40 min ago, the cron may be late' });
    expect(late.find((n) => n.id === 'status-branch')?.state).toBe('warn');
    const down = buildNodes({ ...nothingYet, probe: log(120, 0) });
    expect(down.find((n) => n.id === 'probe')).toMatchObject({ state: 'down', note: 'last probe 2 min ago, down, no answer' });
    expect(down.find((n) => n.id === 'status-branch')).toMatchObject({ state: 'ok', note: '2 probes in the window, 50.00% over thirty days' });
    const missing = buildNodes({ ...nothingYet, probe: 'missing' });
    expect(missing.find((n) => n.id === 'probe')?.state).toBe('unknown');
    expect(missing.find((n) => n.id === 'probe')?.note).toContain('could not be read');
    const failed = buildNodes({ ...nothingYet, probe: null });
    expect(failed.find((n) => n.id === 'status-branch')).toMatchObject({ state: 'unknown', note: 'the status branch could not be read just now' });
  });

  test('the deploy log: in flight is busy, a failed newest run is down, an unreadable API is unknown but main and the image keep the snapshot', () => {
    const run = snapshot.deploys[0];
    const active = { id: 2, n: 2, sha: 'fedcba9876543210fedcba9876543210fedcba98', msg: 'In flight', started: new Date(NOW - 90_000).toISOString(), url: `${REPO}/actions/runs/2`, status: 'in_progress' };
    const busy = buildNodes({ ...nothingYet, runs: { runs: [run], active } });
    expect(busy.find((n) => n.id === 'deploy')).toMatchObject({ state: 'busy', note: 'deploying fedcba9, started 2 min ago' });
    expect(busy.find((n) => n.id === 'main')?.note).toBe('fedcba9 In flight');
    expect(busy.find((n) => n.id === 'image')?.note).toBe('ghcr.io/sbmagar13/sagarbudhathoki.com:abcdef0');
    const failed = buildNodes({ ...nothingYet, runs: { runs: [{ ...run, ok: false, started: new Date(NOW - 3_600_000).toISOString() }, run], active: null } });
    expect(failed.find((n) => n.id === 'deploy')).toMatchObject({ state: 'down', note: 'last deploy failed 1 h ago' });
    expect(failed.find((n) => n.id === 'image')?.note).toBe('ghcr.io/sbmagar13/sagarbudhathoki.com:abcdef0');
    const blocked = buildNodes({ ...nothingYet, runs: null });
    expect(blocked.find((n) => n.id === 'deploy')?.state).toBe('unknown');
    expect(blocked.find((n) => n.id === 'deploy')?.note).toContain('could not be read');
    expect(blocked.find((n) => n.id === 'main')).toMatchObject({ state: 'ok', note: 'abcdef0 Snapshot commit, as of the last build' });
    expect(blocked.find((n) => n.id === 'image')?.state).toBe('ok');
  });

  test('incidents, quality and GitHub', () => {
    const open = { n: 12, title: 'Probe failed', opened: new Date(NOW - 25 * 60_000).toISOString(), closed: null, url: `${REPO}/issues/12` };
    const closed = { ...open, n: 11, closed: new Date(NOW - 20 * 60_000).toISOString() };
    const a = buildNodes({ ...nothingYet, incidents: [open, closed] });
    expect(a.find((n) => n.id === 'incidents')).toMatchObject({ state: 'down', note: '#12 open, 25 min 0 s so far' });
    const b = buildNodes({ ...nothingYet, incidents: [closed] });
    expect(b.find((n) => n.id === 'incidents')).toMatchObject({ state: 'ok', note: 'none open, 1 on record' });
    expect(buildNodes({ ...nothingYet, incidents: null }).find((n) => n.id === 'incidents')?.note).toContain('could not be read');

    const run = {
      sha: 'abc',
      at: new Date(NOW - 2 * 3_600_000).toISOString(),
      lighthouse: { '/': { perf: 93, a11y: 100, bp: 100, seo: 100, fcp: 1, lcp: 2, tbt: 3, cls: 0 } },
      axe: { pages: 61, failed: 0, violations: { critical: 0, serious: 0, moderate: 1, minor: 0 }, items: [] },
      issue: null,
    };
    const good = buildNodes({ ...nothingYet, quality: { v: 1, runs: [run] } });
    expect(good.find((n) => n.id === 'quality')).toMatchObject({ state: 'ok', note: 'home perf 93, axe 1 finding across 61 pages, 2 h ago' });
    const graded = buildNodes({ ...nothingYet, quality: { v: 1, runs: [{ ...run, issue: { n: 40, url: `${REPO}/issues/40` } }] } });
    expect(graded.find((n) => n.id === 'quality')).toMatchObject({ state: 'warn', note: 'home perf 93, axe 1 finding across 61 pages, 2 h ago, issue #40 open' });
    const serious = buildNodes({ ...nothingYet, quality: { v: 1, runs: [{ ...run, axe: { ...run.axe, violations: { ...run.axe.violations, serious: 1 } } }] } });
    expect(serious.find((n) => n.id === 'quality')?.state).toBe('warn');
    const a11y = buildNodes({ ...nothingYet, quality: { v: 1, runs: [{ ...run, lighthouse: { '/': { ...run.lighthouse['/'], a11y: 98 } } }] } });
    expect(a11y.find((n) => n.id === 'quality')?.state).toBe('warn');
    expect(buildNodes({ ...nothingYet, quality: 'missing' }).find((n) => n.id === 'quality')?.state).toBe('unknown');

    const up = { indicator: 'none' as const, description: 'All Systems Operational', updatedAt: null, components: [], degraded: [] };
    expect(buildNodes({ ...nothingYet, upstream: up }).find((n) => n.id === 'github')).toMatchObject({ state: 'ok', note: 'All Systems Operational' });
    const minor = { ...up, indicator: 'minor' as const, description: 'Minor Service Outage', degraded: [{ name: 'Pages', status: 'degraded_performance' }] };
    expect(buildNodes({ ...nothingYet, upstream: minor }).find((n) => n.id === 'github')).toMatchObject({ state: 'warn', note: 'a minor incident: Minor Service Outage, Pages degraded' });
    expect(buildNodes({ ...nothingYet, upstream: { ...up, indicator: 'major' as const } }).find((n) => n.id === 'github')?.state).toBe('down');
    expect(buildNodes({ ...nothingYet, upstream: null }).find((n) => n.id === 'github')?.state).toBe('unknown');

    const you = buildNodes({ ...nothingYet, visitor: { label: 'the UK', zone: 'Europe/London', known: true, worker: true } }).find((n) => n.id === 'you');
    expect(you).toMatchObject({ state: 'ok', note: 'the UK by your clock, the service worker is in control' });
  });
});

test.describe('summary', () => {
  const lit = (states: Partial<Record<SystemNode['id'], SystemNode['state']>>): SystemNode[] =>
    buildNodes(nothingYet).map((n) => ({ ...n, state: states[n.id] ?? 'ok' }));

  test('all ok is up; a pending node keeps it reading', () => {
    expect(summary(lit({}))).toEqual({ state: 'ok', sentence: 'Everything is up.' });
    expect(summary(lit({ github: 'pending' }))).toEqual({ state: 'pending', sentence: 'Reading each part.' });
    expect(summary([])).toEqual({ state: 'pending', sentence: 'Reading each part.' });
  });

  test('down outranks busy outranks pending outranks warn', () => {
    expect(summary(lit({ probe: 'down', deploy: 'busy', github: 'pending' }))).toEqual({ state: 'down', sentence: 'Something is down: the probe says down.' });
    expect(summary(lit({ probe: 'down', incidents: 'down' })).sentence).toBe('Something is down: the probe says down and an incident is open.');
    expect(summary(lit({ deploy: 'busy', probe: 'warn' }))).toEqual({ state: 'busy', sentence: 'Deploying now.' });
    expect(summary(lit({ probe: 'warn', github: 'pending' })).state).toBe('pending');
  });

  test('warnings are listed once each, and unknowns are counted', () => {
    expect(summary(lit({ probe: 'warn', 'status-branch': 'warn' }))).toEqual({ state: 'warn', sentence: 'One thing needs a look: the probe is late.' });
    expect(summary(lit({ edge: 'warn', quality: 'warn' })).sentence).toBe('Two things need a look: this copy did not come through the edge and the last quality run found something.');
    expect(summary(lit({ deploy: 'unknown' }))).toEqual({ state: 'ok', sentence: 'Everything that could be read is up. One part could not be read.' });
    expect(summary(lit({ deploy: 'unknown', incidents: 'unknown' })).sentence).toBe('Everything that could be read is up. Two parts could not be read.');
  });
});
