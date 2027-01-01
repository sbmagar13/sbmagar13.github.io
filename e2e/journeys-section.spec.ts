import { test, expect, type Route } from '@playwright/test';
import { journeyHistory, parseJourneys, passRate } from '../src/lib/journeys';

// The Journeys section of /status reads the journeys log from the
// repository's journeys branch in the browser. It is routed to a fixture
// here, so the arithmetic and the words are what is tested, not GitHub.
// The other logs the page reads are routed too: a small healthy probe log,
// no quality log, a rate-limited API, a healthy GitHub.

test.describe('journeys section', () => {
  // Once the service worker controls a page, WebKit sends its fetches through
  // the worker process, where Playwright cannot route them; the worker passes
  // cross-origin requests straight through in production, so block it here.
  test.use({ serviceWorkers: 'block' });

  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  const HOUR = 3600_000;
  const SHA = '007a6033ac88b15f0b91ca04e327b02780dddcae';
  const ISSUES = 'https://github.com/sbmagar13/sbmagar13.github.io/issues';

  const IDS: [string, string][] = [
    ['home-outage', 'the home model goes down and comes back'],
    ['palette-search', 'the palette finds the teapot and Enter opens it'],
    ['ask', 'a sample question gets an answer with a source'],
    ['play-bytes', 'the daily board takes a move'],
    ['terminal-help', 'the shell boots and answers help'],
    ['status-live', 'the status page reads its live log and lists a deploy'],
  ];
  const BYTES_ERROR = 'Error: expect(received).not.toBe(expected) // the cells did not change';
  const ASK_ERROR = 'Error: Timed out 20000ms waiting for expect(locator).toContainText(expected)';

  // Twenty-six walks, one an hour, every journey passing except Bytes on
  // the twentieth; the newest has no issue open.
  const walk = (i: number) => {
    const journeys = IDS.map(([id, title]) =>
      i === 19 && id === 'play-bytes'
        ? { id, title, ok: false, ms: 60_412, retried: true, error: BYTES_ERROR }
        : { id, title, ok: true, ms: 900 + ((i * 7 + id.length) % 9) * 650, retried: false, error: null },
    );
    const passed = journeys.filter((j) => j.ok).length;
    return { at: iso((25 - i) * HOUR), sha: SHA, journeys, passed, total: journeys.length, issue: null as null | { n: number; url: string } };
  };
  const journeysLog = { v: 1, site: 'https://sagarbudhathoki.com', runs: Array.from({ length: 26 }, (_, i) => walk(i)) };

  const sec = Math.floor(now / 1000);
  const points = Array.from({ length: 96 }, (_, i) => [sec - (95 - i) * 900, 200, 110 + (i % 5) * 4, 250]);
  const probeLog = JSON.stringify({ v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [] });

  const raw = (journeys: string | null) => (r: Route) => {
    const u = r.request().url();
    if (u.includes('journeys/journeys.json')) {
      return journeys === null ? r.fulfill({ status: 404, body: 'Not Found' }) : r.fulfill({ status: 200, contentType: 'application/json', body: journeys });
    }
    if (u.includes('status/probes.json')) return r.fulfill({ status: 200, contentType: 'application/json', body: probeLog });
    return r.fulfill({ status: 404, body: 'Not Found' });
  };

  test.beforeEach(async ({ page }) => {
    await page.route('https://www.githubstatus.com/**', (r) => {
      const u = r.request().url();
      const body = u.includes('components')
        ? JSON.stringify({ components: ['Pages', 'Actions', 'Packages', 'API Requests', 'Git Operations', 'Issues'].map((name) => ({ name, status: 'operational' })) })
        : JSON.stringify({ page: { updated_at: new Date().toISOString() }, status: { indicator: 'none', description: 'All Systems Operational' } });
      return r.fulfill({ status: 200, contentType: 'application/json', body });
    });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limited"}' }));
  });

  test('the newest walk, the rate over twenty-four walks, six rows, and one failed cell in the Bytes strip', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', raw(JSON.stringify(journeysLog)));
    await page.goto('/status/');
    await expect(page.getByTestId('journeys-source')).toContainText('Live from the journeys log', { timeout: 10_000 });
    await expect(page.getByTestId('journeys-passing')).toContainText('6 of 6');
    await expect(page.getByTestId('journeys-passing')).toContainText('007a603');
    const rate = await page.getByTestId('journeys-rate').textContent();
    const pct = Number(/(\d+(?:\.\d+)?)%/.exec(rate ?? '')?.[1]);
    expect(pct).toBeLessThan(100);
    expect(pct).toBeGreaterThan(95);
    await expect(page.getByTestId('journeys-median')).toContainText(/\d (ms|s)/);
    const list = page.getByTestId('journeys-list');
    await expect(list.locator('li')).toHaveCount(6);
    await expect(list.locator('li[data-ok]')).toHaveCount(6);
    const bytes = page.getByTestId('journeys-strip-play-bytes');
    await expect(bytes).toHaveAttribute('aria-label', 'last 24 runs, 23 passed');
    await expect(bytes.locator('span:not([data-ok])')).toHaveCount(1);
    await expect(bytes.locator('span')).toHaveCount(24);
    await expect(page.getByTestId('journeys-strip-ask')).toHaveAttribute('aria-label', 'last 24 runs, 24 passed');
    await expect(page.getByTestId('journeys-issue')).toHaveCount(0);
  });

  test('a failed journey in the newest walk: the row says so with the error, the tile counts it, the issue is linked', async ({ page }) => {
    const failed = structuredClone(journeysLog);
    const last = failed.runs[failed.runs.length - 1];
    const ask = last.journeys.find((j) => j.id === 'ask')!;
    ask.ok = false;
    ask.ms = 61_020;
    ask.retried = true;
    ask.error = ASK_ERROR;
    last.passed = 5;
    last.issue = { n: 21, url: `${ISSUES}/21` };
    await page.route('https://raw.githubusercontent.com/**', raw(JSON.stringify(failed)));
    await page.goto('/status/');
    await expect(page.getByTestId('journeys-source')).toContainText('Live from the journeys log', { timeout: 10_000 });
    await expect(page.getByTestId('journeys-passing')).toContainText('5 of 6');
    const row = page.getByTestId('journeys-list').locator('li').filter({ hasText: 'sample question' });
    await expect(row).toContainText('failed');
    await expect(row).not.toContainText('passed');
    await expect(row.locator('code')).toHaveText(ASK_ERROR);
    await expect(row).toContainText('61.0 s');
    await expect(row).not.toHaveAttribute('data-ok', '');
    await expect(page.getByTestId('journeys-strip-ask')).toHaveAttribute('aria-label', 'last 24 runs, 23 passed');
    const issue = page.getByTestId('journeys-issue');
    await expect(issue).toHaveText('#21');
    await expect(issue).toHaveAttribute('href', `${ISSUES}/21`);
    await expect(page.getByTestId('journeys-source')).toContainText('One is open now');
  });

  test('before the first walk the page says so', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', raw(null));
    await page.goto('/status/');
    await expect(page.getByTestId('journeys-source')).toContainText('Not walked yet. The first walk runs after the next deploy.', { timeout: 10_000 });
    // The probe log still arrived: the routes dispatch on the file.
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log');
  });

  test('the arithmetic: parseJourneys is tolerant, journeyHistory is oldest first, passRate counts journeys', () => {
    const log = parseJourneys(journeysLog);
    expect(log).not.toBeNull();
    expect(log!.runs).toHaveLength(26);
    expect(log!.runs[0].at < log!.runs[25].at).toBe(true);
    expect(log!.runs[19].passed).toBe(5);
    expect(log!.runs[19].journeys.find((j) => j.id === 'play-bytes')).toMatchObject({ ok: false, retried: true, error: BYTES_ERROR });

    // Nothing, or the wrong shape, is null; a run without a time is dropped;
    // a journey without an id is dropped; the rest gets the value that
    // claims least, and passed and total are counted when missing.
    expect(parseJourneys(null)).toBeNull();
    expect(parseJourneys('x')).toBeNull();
    expect(parseJourneys({ v: 1, runs: 'x' })).toBeNull();
    const sparse = parseJourneys({
      runs: [
        { at: iso(HOUR), journeys: [{ id: 'ask', ok: true, ms: 1200 }, { title: 'no id' }, { id: 'play-bytes', ok: 'yes', ms: -5 }] },
        { sha: SHA, journeys: [] },
        { at: iso(0), issue: { n: '7' } },
      ],
    });
    expect(sparse!.runs).toHaveLength(2);
    expect(sparse!.runs[0].journeys).toEqual([
      { id: 'ask', title: 'ask', ok: true, ms: 1200, retried: false, error: null },
      { id: 'play-bytes', title: 'play-bytes', ok: false, ms: 0, retried: false, error: null },
    ]);
    expect(sparse!.runs[0]).toMatchObject({ sha: null, passed: 1, total: 2, issue: null });
    expect(sparse!.runs[1]).toMatchObject({ journeys: [], passed: 0, total: 0, issue: null });

    // The last twenty-four of twenty-six walks are the third to the last;
    // the twentieth is the eighteenth of those.
    const h = journeyHistory(log, 'play-bytes');
    expect(h).toHaveLength(24);
    expect(h.filter((ok) => !ok)).toHaveLength(1);
    expect(h[17]).toBe(false);
    expect(journeyHistory(log, 'home-outage', 5)).toEqual([true, true, true, true, true]);
    expect(journeyHistory(log, 'not-a-journey')).toEqual([]);
    expect(journeyHistory(null, 'ask')).toEqual([]);

    expect(passRate(log)).toEqual({ passed: 143, total: 144 });
    expect(passRate(log, 2)).toEqual({ passed: 12, total: 12 });
    expect(passRate(log, 100)).toEqual({ passed: 155, total: 156 });
    expect(passRate(null)).toEqual({ passed: 0, total: 0 });
  });
});
