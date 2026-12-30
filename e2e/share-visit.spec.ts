import { test, expect } from '@playwright/test';

// /map, "Share my visit": with three rooms seeded (and this one recorded on
// arrival) the button draws the card (the webfonts, a 2400 by 1260 canvas)
// and, where the share sheet cannot take files, saves it as a PNG named for
// the room count.

const VISITED = ['/', '/play', '/me'];
const STAMPS = ['palette'];

test('/map/ shares the visit as a PNG of the current tally', async ({ page }) => {
  await page.addInitScript(
    ({ visited, stamps }: { visited: string[]; stamps: string[] }) => {
      window.localStorage.setItem('site:visited', JSON.stringify(visited));
      window.localStorage.setItem('sb_discoveries', JSON.stringify(stamps));
      // Headless browsers cannot open a share sheet, so take the save path
      // everywhere, the way a desktop browser without Web Share does.
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    },
    { visited: VISITED, stamps: STAMPS },
  );

  await page.goto('/map/');

  // The caption changes to Saved for a moment, so the locator takes either name.
  const button = page.getByRole('button', { name: /^(Share my visit|Saved|Shared|Could not share)$/ });
  await expect(button).toHaveText('Share my visit', { timeout: 15_000 });

  // The fonts are awaited on the click; give them room on a cold runner.
  const downloaded = page.waitForEvent('download', { timeout: 15_000 });
  await button.click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/^my-visit-\d+-rooms\.png$/);
  await expect(button).toHaveText('Saved', { timeout: 15_000 });

  // The card is a real PNG, not an empty blob.
  const path = await download.path();
  expect(path).toBeTruthy();
  const fs = await import('node:fs');
  const head = fs.readFileSync(path as string).subarray(0, 8);
  expect(Array.from(head)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});
