import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// /status, "Share as image": the numbers on the page drawn as a PNG. The
// two logs are routed to fixtures the way the status tests in smoke.spec.ts
// do it, the share sheet is taken away so the save path runs everywhere,
// and the file that lands is checked to be a real PNG with something in it.

const now = Math.floor(Date.now() / 1000);
const points = Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 900, 200, 100 + (i % 7) * 5, 240]);
const probeLog = JSON.stringify({ v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [] });

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test.describe('share status', () => {
  // Once the service worker controls a page, WebKit sends its fetches
  // through the worker process, where Playwright cannot route them.
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: probeLog }));
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limited"}' }));
    await page.route('https://www.githubstatus.com/**', (r) => {
      const u = r.request().url();
      const body = u.includes('components')
        ? JSON.stringify({ components: ['Pages', 'Actions', 'Packages', 'API Requests', 'Git Operations', 'Issues'].map((name) => ({ name, status: 'operational' })) })
        : JSON.stringify({ page: { updated_at: new Date().toISOString() }, status: { indicator: 'none', description: 'All Systems Operational' } });
      return r.fulfill({ status: 200, contentType: 'application/json', body });
    });
    // Headless browsers cannot open a share sheet, so take the save path
    // everywhere, the way a desktop browser without Web Share does.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    });
  });

  test('pressing the button saves a PNG named for the day', async ({ page }) => {
    await page.goto('/status/');
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log', { timeout: 10_000 });

    const button = page.getByTestId('share-status');
    await expect(button).toHaveText('Share as image');
    await expect(button).toHaveAccessibleName('Share the status as an image');

    // The fonts are awaited on the click; give them room on a cold runner.
    const downloaded = page.waitForEvent('download', { timeout: 15_000 });
    await button.click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toMatch(/^status-\d{4}-\d{2}-\d{2}\.png$/);
    await expect(button).toHaveText('Saved', { timeout: 15_000 });

    // A real PNG, and not an empty one: the card is two rows of tiles of text.
    const path = await download.path();
    expect(path).toBeTruthy();
    const bytes = readFileSync(path as string);
    expect(Array.from(bytes.subarray(0, 8))).toEqual(PNG_MAGIC);
    expect(bytes.length).toBeGreaterThan(20 * 1024);
  });

  test('mobile: the button is visible and nothing scrolls sideways', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    await page.goto('/status/');
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log', { timeout: 10_000 });
    await expect(page.getByTestId('share-status')).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});
