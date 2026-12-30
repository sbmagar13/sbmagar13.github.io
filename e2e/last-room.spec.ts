import { test, expect } from '@playwright/test';

// "Pick up where you left": the home page names the last room a returning
// visitor was in and links back to it. The record is written by Fun on
// route changes; here it is seeded straight into localStorage before the
// page loads, so the test is about the reading side only.

const KEY = 'site:last';

test.describe('last room', () => {
  test('an hour away: the hero offers the last room', async ({ page }) => {
    await page.addInitScript(
      ([key, path]) => {
        localStorage.setItem(key, JSON.stringify({ path, at: Date.now() - 3_600_000 }));
      },
      [KEY, '/play/bisect'] as const,
    );
    await page.goto('/');
    // The hero words and the line itself animate in; toBeVisible and
    // toHaveAttribute both retry, so the entrance never races the check.
    const line = page.getByTestId('last-room');
    await expect(line).toBeVisible();
    await expect(line).toHaveText('Last time you were in Bisect. Pick up there.');
    const link = line.getByRole('link', { name: 'Pick up there.' });
    await expect(link).toHaveAttribute('href', /^\/play\/bisect\/?$/);
  });

  test('just now: nothing is offered', async ({ page }) => {
    await page.addInitScript(
      ([key, path]) => {
        localStorage.setItem(key, JSON.stringify({ path, at: Date.now() }));
      },
      [KEY, '/play/bisect'] as const,
    );
    await page.goto('/');
    // Wait for the hero to be up, then give the client effect a beat: the
    // line mounts after hydration, so an immediate count of zero would
    // pass even if the rule were broken.
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    await expect(page.getByText('eu-north-1', { exact: true }).first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('last-room')).toHaveCount(0);
  });
});
