import { test, expect } from '@playwright/test';

// /me, "Share the image": with six layers pulled the button draws the card
// (two photographs, the webfonts, a 2400 by 1260 canvas) and, where the
// share sheet cannot take files, saves it as a PNG named for the progress.

const PULLED = ['base', 'degree', 'ai-ml', 'cloudyfox', 'eventlogic', 'incident'];

test('/me/ shares the image as a PNG of the current pull', async ({ page }) => {
  await page.addInitScript((ids: string[]) => {
    window.localStorage.setItem('site:image', JSON.stringify(ids));
    // Headless browsers cannot open a share sheet, so take the save path
    // everywhere, the way a desktop browser without Web Share does.
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  }, PULLED);

  await page.goto('/me/');
  await expect(page.getByText('6 of 12 layers.').first()).toBeVisible();

  // The caption changes to Saved for a moment, so the locator takes either name.
  const button = page.getByRole('button', { name: /^(Share the image|Saved|Shared|Could not share)$/ });
  await expect(button).toHaveText('Share the image');

  // The pictures are fetched on the click; give them room on a cold runner.
  const downloaded = page.waitForEvent('download', { timeout: 15_000 });
  await button.click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect(download.suggestedFilename()).toBe('sagar-latest-6-of-12.png');
  await expect(button).toHaveText('Saved');

  // The card is a real PNG, not an empty blob.
  const path = await download.path();
  expect(path).toBeTruthy();
  const fs = await import('node:fs');
  const head = fs.readFileSync(path as string).subarray(0, 8);
  expect(Array.from(head)).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});
