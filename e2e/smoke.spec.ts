import { test, expect } from '@playwright/test';

// Minimal regression net for the static export. Three recent waves
// landed on the mobile path with zero automated checks; these tests
// assert the export still serves and the entry points still render,
// on both a desktop viewport and a Pixel 7 descriptor.

test.describe('home', () => {
  test('/ loads the hero and the system model', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Sagar Budhathoki/);
    await expect(page.getByRole('heading', { level: 1, name: /Break it/ })).toBeVisible();
    // The board is server-rendered, so the regions are there before any
    // measurement finishes.
    await expect(page.getByText('eu-north-1', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lose Stockholm' })).toBeVisible();
  });

  test('/ losing both regions takes the page down, restore brings it back', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Lose Dublin' }).click();
    await page.getByRole('button', { name: 'Lose Stockholm' }).click();
    await expect(page.getByRole('heading', { name: 'Service unavailable.' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Restore everything' }).first().click();
    await expect(page.getByRole('heading', { name: 'Service unavailable.' })).toBeHidden({ timeout: 10_000 });
    await expect(page.getByRole('heading', { level: 2, name: 'Field notes' })).toBeVisible();
  });

  test('/3d/#projects deep link leaves the hero and shows the nav', async ({ page }) => {
    await page.goto('/3d/#projects');
    // The header only mounts once the active section is not the hero,
    // so a visible nav label proves the deep link landed on the scene.
    // Scoped to the nav landmark: the left-edge section dots also carry
    // a "Go to PROJECTS" label.
    await expect(
      page.getByRole('navigation').getByRole('button', { name: /PROJECTS/ }),
    ).toBeVisible();
  });
});

test('/terminal/ boots into the shell', async ({ page }) => {
  await page.goto('/terminal/');
  // Fresh sessions play the boot screen first; returning sessions go
  // straight to xterm. Either one proves the page is alive.
  const xterm = page.locator('.xterm');
  const bootScreen = page.getByRole('heading', { name: 'sagar.sh' });
  await expect(xterm.or(bootScreen).first()).toBeVisible();
});

// Plain content routes: assert they exist in the export and render
// something. Kept loose on purpose so copy edits never break the net.
for (const path of ['/work/', '/resume/', '/colophon/']) {
  test(`${path} responds with content`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response, `no response for ${path}`).not.toBeNull();
    expect(response!.status()).toBe(200);
    await expect(page.locator('body')).not.toBeEmpty();
  });
}

test('mobile: terminal runs a command from the native input bar', async ({ page }) => {
  // The native input bar is md:hidden, so this only applies on mobile widths.
  // xterm cannot take keyboard input on phones; the input bar drives it.
  const vp = page.viewportSize();
  test.skip(!vp || vp.width >= 768, 'mobile-only input bar');
  await page.goto('/terminal/');
  const input = page.getByLabel('Terminal command input');
  await input.waitFor({ state: 'visible', timeout: 15000 }); // after the boot screen
  await input.fill('help');
  await page.getByRole('button', { name: 'Run command' }).click();
  await expect(page.locator('.xterm')).toContainText(/AVAILABLE COMMANDS/i, { timeout: 8000 });
});

test.describe('play', () => {
  test('/play/ lists every game', async ({ page }) => {
    await page.goto('/play/');
    await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
    // Each card is one link whose accessible name starts with the glyph's
    // label, so match the title anywhere in the name.
    for (const name of ['Ping', 'Untangle', 'On call', 'Cron', 'Rack lights', 'Runbook', 'Bisect', 'Bytes', 'Status']) {
      await expect(page.getByRole('link', { name: new RegExp(`\\b${name}\\b`) }).first()).toBeVisible();
    }
  });

  for (const slug of ['ping', 'untangle', 'on-call', 'cron', 'lights', 'type', 'bisect', 'bytes', 'status']) {
    test(`/play/${slug}/ renders its board without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const response = await page.goto(`/play/${slug}/`);
      expect(response!.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Play' }).first()).toBeVisible();
      await page.waitForTimeout(500);
      expect(errors).toEqual([]);
    });
  }

  test('/tools/ explains a cron expression', async ({ page }) => {
    await page.goto('/tools/');
    await expect(page.getByRole('heading', { level: 1, name: 'Tools' })).toBeVisible();
    await expect(page.getByText(/every 5 minutes/i).first()).toBeVisible();
  });
});

test.describe('learn', () => {
  test('/learn/ lists every page', async ({ page }) => {
    await page.goto('/learn/');
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    for (const name of ['This page, timed', 'The latency ladder', 'The nines', 'Words we say on call']) {
      await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible();
    }
  });

  for (const slug of ['request', 'latency', 'nines', 'glossary']) {
    test(`/learn/${slug}/ renders without errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const response = await page.goto(`/learn/${slug}/`);
      expect(response!.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(500);
      expect(errors).toEqual([]);
    });
  }
});

test.describe('finding things', () => {
  test('the palette finds the teapot', async ({ page }) => {
    await page.goto('/learn/');
    await page.getByRole('button', { name: 'Search this site' }).click();
    const box = page.getByRole('combobox');
    await expect(box).toBeVisible();
    await box.fill('teapot');
    await expect(page.getByRole('option').first()).toContainText('418', { timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
  });

  test('/search.json carries the whole site', async ({ request }) => {
    const res = await request.get('/search.json');
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { items: { group: string; href: string }[] };
    expect(body.items.length).toBeGreaterThan(300);
    expect(body.items.some((i) => i.href === '/play/ping')).toBe(true);
    expect(body.items.some((i) => i.group === 'term')).toBe(true);
  });

  test('/map/ draws the rooms', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/map/');
    await expect(page.getByRole('heading', { level: 1, name: 'Map' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Go on\. Break it\./ }).first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });

  test('/cheatsheet/ has the numbers', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/cheatsheet/');
    await expect(page.getByRole('heading', { level: 1, name: 'Cheat sheet' })).toBeVisible();
    await expect(page.getByText('SIGKILL').first()).toBeVisible();
    await expect(page.getByText('6379').first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });
});

test('unknown URLs get the 404 page', async ({ page }) => {
  // Both `npx serve` and GitHub Pages serve out/404.html with a 404
  // status for paths that do not exist (verified against serve locally).
  // The site ships a custom terminal-themed not-found page.
  const response = await page.goto('/definitely-not-a-page/');
  expect(response).not.toBeNull();
  expect(response!.status()).toBe(404);
  await expect(page.getByText('No such file or directory')).toBeVisible();
});
