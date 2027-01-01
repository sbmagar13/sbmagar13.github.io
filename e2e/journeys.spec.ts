import { test, expect, type Page } from '@playwright/test';

// The journeys behind the Journeys section of /status. These run against
// the live site (playwright.live.config.ts, baseURL from SITE), every hour
// and after every deploy, from a GitHub-hosted runner. No routes, no
// fixtures, no mocks: a real browser doing the thing a visitor does. An
// HTTP probe says a page answered 200; a journey says the page worked.
//
// Each title starts with a stable id in brackets; scripts/journeys.mjs
// keys on it, so the ids are part of the contract and the words after
// them are not. Live data changes by the day, so every assertion here
// holds for any day's board, any hour's log, and any palette ranking.

test.describe('journeys', () => {
  // The worker would otherwise answer some of these from its cache, and
  // a cached page proves nothing about the site.
  test.use({ serviceWorkers: 'block' });

  // The main suite picks this file up too (same testDir) and would walk
  // the local export on a phone descriptor; these only mean anything
  // against the live site, so any other project skips them.
  test.beforeEach(() => {
    test.skip(test.info().project.name !== 'live', 'journeys run against the live site only (playwright.live.config.ts)');
  });

  test('[home-outage] the home model goes down and comes back', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    await page.getByRole('button', { name: 'Lose Dublin' }).click();
    await page.getByRole('button', { name: 'Lose Stockholm' }).click();
    await expect(page.getByRole('heading', { name: 'Service unavailable.' })).toBeVisible();
    // The lights go out with the model.
    await expect(page.locator('html[data-blackout]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Restore everything' }).first().click();
    await expect(page.getByRole('heading', { name: 'Service unavailable.' })).toBeHidden();
    await expect(page.locator('html[data-blackout]')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Field notes' })).toBeVisible();
  });

  test('[palette-search] the palette finds the teapot and Enter opens it', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    const box = page.getByRole('combobox');
    await expect(box).toBeVisible();
    await box.fill('teapot');
    const teapot = page.getByRole('option').filter({ hasText: /418 I.m a teapot/ });
    await expect(teapot).toBeVisible();
    // The ranking is the site's business; walk down to the row, then Enter.
    await moveTo(page, teapot);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/play\/status\//);
    await expect(page.getByRole('heading', { level: 1, name: 'Status' })).toBeVisible();
  });

  test('[ask] a sample question gets an answer with a source', async ({ page }) => {
    await page.goto('/ask/');
    await expect(page.getByRole('heading', { level: 1, name: /Ask me anything/ })).toBeVisible();
    await page.getByRole('button', { name: 'Do you have production Kubernetes experience?' }).click();
    const answer = page.getByTestId('ask-answer');
    await expect(answer).toBeVisible();
    await expect(answer).toContainText('K3s');
    await expect(answer.getByRole('link', { name: '/work' })).toHaveAttribute('href', /\/work/);
  });

  test('[play-bytes] the daily board takes a move', async ({ page }) => {
    await page.goto('/play/bytes/');
    const board = page.getByRole('grid');
    await expect(board).toBeVisible();
    // Cells name their tile ("4 GB" or "empty"), so the cells are the board.
    const cells = () => page.getByRole('gridcell').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join());
    await expect.poll(cells).toContain('GB');
    const before = await cells();
    await board.focus();
    // A fresh board always has a direction that moves something; the
    // first that does spawns a tile, and the cells are no longer the same.
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      await page.keyboard.press(key);
      if ((await cells()) !== before) break;
    }
    await expect.poll(cells).not.toBe(before);
    await expect.poll(cells).toContain('GB');
  });

  test('[terminal-help] the shell boots and answers help', async ({ page }) => {
    await page.goto('/terminal/');
    // Fresh sessions play the boot screen first; xterm comes up after it.
    const xterm = page.locator('.xterm');
    await xterm.waitFor({ state: 'visible', timeout: 30_000 });
    await xterm.click();
    await page.keyboard.type('help');
    await page.keyboard.press('Enter');
    // xterm only keeps the visible rows in the DOM, so match the tail of
    // the help text, which is on screen once the output has scrolled.
    await expect(xterm).toContainText(/Tab completes/);
  });

  test('[status-live] the status page reads its live log and lists a deploy', async ({ page }) => {
    await page.goto('/status/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log');
    await expect(page.getByTestId('status-runs').locator('li').first()).toBeVisible();
    await expect(page.getByTestId('status-runs').locator('li').first()).toContainText(/deployed|failed/);
  });
});

/** Press ArrowDown until `row` is the active option of the palette. The
 *  first row is active as soon as the list has rendered, so the number
 *  of presses is the row's index. */
async function moveTo(page: Page, row: ReturnType<Page['getByRole']>) {
  const options = page.getByRole('option');
  const texts = await options.allTextContents();
  const want = await row.first().textContent();
  const index = texts.findIndex((t) => t === want);
  for (let i = 0; i < Math.max(0, index); i++) await page.keyboard.press('ArrowDown');
  await expect(row.first()).toHaveAttribute('aria-selected', 'true');
}
