import { test, expect, type Route } from '@playwright/test';

// /status: the replay of the last deploy. The GitHub API is routed to one
// finished run and its six timed steps, six minutes end to end, so the
// replay should take six seconds and say so.

const REPO = 'https://github.com/sbmagar13/sbmagar13.github.io';

function fixtures() {
  const now = Math.floor(Date.now() / 1000);
  const iso = (secondsAgo: number) => new Date((now - secondsAgo) * 1000).toISOString();
  const run = {
    id: 998,
    run_number: 998,
    status: 'completed',
    conclusion: 'success',
    head_branch: 'main',
    run_started_at: iso(86_400),
    created_at: iso(86_400 + 5),
    updated_at: iso(86_400 - 360),
    head_sha: '1111111aaaaaaa1111111aaaaaaa1111111aaaaa',
    html_url: `${REPO}/actions/runs/998`,
    head_commit: { message: 'Yesterday', timestamp: iso(86_400 + 40) },
  };
  // Six steps, 5 s, 12 s, 60 s, 180 s, 90 s and 13 s: six minutes.
  const lengths = [5, 12, 60, 180, 90, 13];
  const names = ['Checkout', 'Setup Node.js', 'Install dependencies', 'Build', 'Smoke tests against the build', 'Deploy'];
  let t = 86_400;
  const steps = lengths.map((len, i) => {
    const started_at = iso(t);
    t -= len;
    return { name: names[i], status: 'completed', conclusion: 'success', started_at, completed_at: iso(t) };
  });
  const jobs = { jobs: [{ name: 'build-and-deploy', status: 'completed', conclusion: 'success', steps }] };
  const points = Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 900, 200, 100 + (i % 7) * 5, 240]);
  const log = { v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [] as unknown[] };
  return { run, jobs, log, iso };
}

const api = (f: ReturnType<typeof fixtures>) => (r: Route) => {
  const u = r.request().url();
  const body = u.includes('/actions/runs/998/jobs')
    ? JSON.stringify(f.jobs)
    : u.includes('/workflows/deploy.yml/runs')
      ? JSON.stringify({ workflow_runs: [f.run] })
      : u.includes('/issues')
        ? '[]'
        : '{}';
  return r.fulfill({ status: 200, contentType: 'application/json', body });
};

test.describe('replay', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    const f = fixtures();
    await page.route('https://api.github.com/**', api(f));
    await page.route('https://raw.githubusercontent.com/**', (r) => {
      const u = r.request().url();
      if (u.includes('probes.json')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(f.log) });
      return r.fulfill({ status: 404, body: 'Not Found' });
    });
    await page.route('https://www.githubstatus.com/**', (r) => {
      const u = r.request().url();
      const body = u.includes('components')
        ? JSON.stringify({ components: ['Pages', 'Actions', 'Packages', 'API Requests', 'Git Operations', 'Issues'].map((name) => ({ name, status: 'operational' })) })
        : JSON.stringify({ page: { updated_at: f.iso(60) }, status: { indicator: 'none', description: 'All Systems Operational' } });
      return r.fulfill({ status: 200, contentType: 'application/json', body });
    });
  });

  // The live deploy log has to land first, so the replay reads run 998 and
  // not whichever run the build snapshot names.
  async function open(page: import('@playwright/test').Page) {
    await page.goto('/status/');
    await expect(page.getByTestId('status-runs')).toContainText('Yesterday', { timeout: 15_000 });
    const button = page.getByTestId('replay-button');
    await expect(button).toHaveText('Replay the last deploy');
    await expect(button).toHaveAttribute('aria-label', 'Replay the last deploy, sixty times faster');
    return button;
  }

  test('six steps play in six seconds and the readout says so', async ({ page }) => {
    const button = await open(page);
    await button.click();
    const track = page.getByTestId('replay-track');
    await expect(track).toBeVisible({ timeout: 10_000 });
    const steps = page.getByTestId('replay-step');
    await expect(steps).toHaveCount(6);
    await expect(steps.nth(3)).toHaveAttribute('data-name', 'Build');
    // The longest step is the widest.
    const widths = await steps.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    expect(Math.max(...widths)).toBe(widths[3]);
    expect(widths[0]).toBeLessThan(widths[1]);
    await expect(page.getByTestId('replay-clock')).toHaveText('6 min 0 s in 6 s', { timeout: 10_000 });
    await expect(button).toHaveText('Replay again');
    await expect(button).toHaveAttribute('aria-label', 'Replay again, sixty times faster');
    await expect(track).toHaveAttribute('data-done', '');
    // Every name is dark at the end.
    await expect(page.locator('[data-testid="replay"] ol li[data-reached]')).toHaveCount(6);
  });

  test('under reduced motion the track is filled at once and the readout shows the total', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const button = await open(page);
    await button.click();
    const track = page.getByTestId('replay-track');
    await expect(track).toHaveAttribute('data-done', '', { timeout: 10_000 });
    await expect(page.getByTestId('replay-step')).toHaveCount(6);
    await expect(page.getByTestId('replay-clock')).toHaveText('6 min 0 s');
    const filled = await track.locator('[data-fill]').evaluateAll((els) => els.every((el) => getComputedStyle(el).transform === 'matrix(1, 0, 0, 1, 0, 0)' || getComputedStyle(el).transform === 'none'));
    expect(filled).toBe(true);
    await expect(track.locator('span:not([data-testid])')).toHaveCount(0);
    await expect(button).toHaveText('Replay again');
  });

  test('mobile: the track renders and nothing scrolls sideways', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    const button = await open(page);
    await button.click();
    await expect(page.getByTestId('replay-track')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('replay-step')).toHaveCount(6);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
    await expect(page.getByTestId('replay-clock')).toHaveText('6 min 0 s in 6 s', { timeout: 10_000 });
  });
});
