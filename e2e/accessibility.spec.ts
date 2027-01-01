import { test, expect } from '@playwright/test';

// /accessibility: the statement whose numbers come from the quality log.
// The log is routed here so the tests never reach GitHub, and the service
// worker is blocked so WebKit's fetches stay routable (the same reasons as
// the status describe in smoke.spec.ts).

const lh = (a11y = 100) => ({ perf: 95, a11y, bp: 100, seo: 100, fcp: 1100, lcp: 2500, tbt: 20, cls: 0 });
const qualityLog = JSON.stringify({
  v: 1,
  runs: [
    {
      sha: 'abc1234def5678abc1234def5678abc1234def56',
      at: new Date(Date.now() - 600_000).toISOString(),
      lighthouse: { '/': lh(), '/work/': lh(98), '/play/': lh(), '/learn/': lh(), '/status/': lh(), '/trace/': lh() },
      axe: {
        pages: 69,
        failed: 0,
        violations: { critical: 0, serious: 1, moderate: 1, minor: 0 },
        items: [
          { path: '/terminal/', id: 'color-contrast', impact: 'serious', nodes: 1 },
          { path: '/3d/', id: 'region', impact: 'moderate', nodes: 11 },
        ],
      },
      issue: null,
    },
  ],
});

const withLog = (r: import('@playwright/test').Route) =>
  r.request().url().includes('quality')
    ? r.fulfill({ status: 200, contentType: 'application/json', body: qualityLog })
    : r.fulfill({ status: 404, body: 'Not Found' });

test.describe('accessibility', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limited"}' }));
  });

  test('the tiles and the list come from the quality log, live', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', withLog);
    await page.goto('/accessibility/');
    await expect(page.getByTestId('a11y-source')).toContainText('Live from the quality log', { timeout: 10_000 });
    await expect(page.getByTestId('a11y-source')).toContainText('abc1234');
    await expect(page.getByTestId('a11y-pages')).toContainText('69');
    await expect(page.getByTestId('a11y-lowest')).toContainText('98');
    await expect(page.getByTestId('a11y-findings')).toContainText('2');
    await expect(page.getByTestId('a11y-findings')).toContainText('1 serious');
    const items = page.getByTestId('a11y-items');
    await expect(items.locator('li')).toHaveCount(2);
    await expect(items.locator('li').first()).toContainText('color-contrast');
    await expect(items.locator('li').first()).toContainText('/terminal/');
    await expect(items.getByRole('link', { name: 'color-contrast' })).toHaveAttribute('href', /dequeuniversity\.com\/rules\/axe\/[\d.]+\/color-contrast$/);
  });

  test('without the log the page says what it is showing, and still states the target', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'Not Found' }));
    await page.goto('/accessibility/');
    // The build snapshot may hold a real run, in which case the page shows
    // it and says so; with none it says nothing has been measured. Both are true.
    await expect(page.getByTestId('a11y-source')).toContainText(/Not measured yet|snapshot from the last build|Live/, { timeout: 10_000 });
    await expect(page.getByRole('heading', { level: 2, name: /the target/i })).toBeVisible();
    await expect(page.getByTestId('a11y-target')).toContainText('WCAG 2.1');
  });

  test('one h1, and the h2s in the order of the statement', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', withLog);
    await page.goto('/accessibility/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/measured, not claimed/i);
    const h2s = (await page.locator('main h2').allTextContents()).map((t) => t.trim().toLowerCase());
    expect(h2s).toEqual(['the target', 'what the grader found', 'how it is checked', 'known limits', 'report a problem']);
  });

  test('mobile: the page has no horizontal scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    await page.route('https://raw.githubusercontent.com/**', withLog);
    await page.goto('/accessibility/');
    await expect(page.getByTestId('a11y-items').locator('li')).toHaveCount(2, { timeout: 10_000 });
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});
