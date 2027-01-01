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
    // The lights go out with the model.
    await expect(page.locator('html[data-blackout]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Restore everything' }).first().click();
    await expect(page.getByRole('heading', { name: 'Service unavailable.' })).toBeHidden({ timeout: 10_000 });
    await expect(page.locator('html[data-blackout]')).toHaveCount(0);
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
  // xterm only keeps the visible rows in the DOM, so match the tail of the
  // help text, which is on screen once the output has finished scrolling.
  await expect(page.locator('.xterm')).toContainText(/Tab completes/, { timeout: 8000 });
});

test.describe('play', () => {
  test('/play/ lists every game', async ({ page }) => {
    await page.goto('/play/');
    await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
    // Each card is one link whose accessible name starts with the glyph's
    // label, so match the title anywhere in the name.
    for (const name of ['Ping', 'Untangle', 'On call', 'Cron', 'Rack lights', 'Runbook', 'Bisect', 'Bytes', 'Status', 'Queue']) {
      await expect(page.getByRole('link', { name: new RegExp(`\\b${name}\\b`) }).first()).toBeVisible();
    }
  });

  for (const slug of ['ping', 'untangle', 'on-call', 'cron', 'lights', 'type', 'bisect', 'bytes', 'status', 'queue']) {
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

  test('every game shows its keyboard legend only where there is a keyboard', async ({ page, isMobile }) => {
    for (const slug of ['ping', 'untangle', 'on-call', 'cron', 'lights', 'type', 'bisect', 'bytes', 'status', 'queue']) {
      await page.goto(`/play/${slug}/`);
      const legend = page.getByRole('list', { name: 'Keyboard shortcuts' }).first();
      if (isMobile) await expect(legend).toBeHidden();
      else await expect(legend).toBeVisible();
    }
  });

  test('/play/ dailies strip knows all eight dailies', async ({ page }) => {
    await page.goto('/play/');
    const strip = page.getByLabel("Today's dailies");
    for (const name of ['Ping', 'Rack lights', 'Bisect', 'Status', 'Runbook', 'Bytes', 'Cron', 'Queue']) {
      await expect(strip.getByRole('link', { name })).toBeVisible();
    }
  });

  test('/play/type/ has a daily, a sprint and six incidents that explain themselves', async ({ page }) => {
    await page.goto('/play/type/');
    await expect(page.getByRole('button', { name: /Today.s runbook/ })).toBeVisible();
    await expect(page.getByRole('button', { name: '30 seconds' })).toBeVisible();
    await page.getByRole('button', { name: 'Incident' }).click();
    const picker = page.getByRole('list', { name: 'Incidents' });
    await expect(picker.getByRole('button')).toHaveCount(6);
    await expect(picker.getByRole('button', { name: /Disk full/ })).toBeVisible();
  });

  test('/play/bytes/ deals the same daily board to everyone and keeps it across a reload', async ({ page }) => {
    await page.goto('/play/bytes/');
    const board = page.getByRole('grid');
    await expect(board).toBeVisible();
    await board.focus();
    for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) await page.keyboard.press(key);
    const saved = await page.evaluate(() => {
      const d = new Date();
      const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
      return JSON.parse(localStorage.getItem(`play:bytes:${day}`) ?? 'null');
    });
    expect(saved).not.toBeNull();
    expect(saved.done).toBe(false);
    expect(saved.moves).toBeGreaterThan(0);
    // Cells name their tile ("4 GB" or "empty"); the tile layer also holds
    // the ghosts of the last merge, so it is not the thing to compare.
    const cells = () => page.getByRole('gridcell').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).join());
    const before = await cells();
    expect(before).toContain('GB');
    await page.reload();
    await expect(page.getByRole('grid')).toBeVisible();
    await expect.poll(cells).toBe(before);
  });

  test('/play/cron/ reads a row back in words and sets three schedules a day', async ({ page }) => {
    await page.goto('/play/cron/');
    await expect(page.getByText('every 4th step from 0').first()).toBeVisible();
    await page.getByRole('tab', { name: /Today/ }).click();
    await expect(page.locator('[data-target]')).toHaveCount(3);
  });

  test('/play/lights/ has a ladder that starts at 3 by 3', async ({ page }) => {
    await page.goto('/play/lights/');
    await page.getByRole('button', { name: 'Ladder' }).click();
    await expect(page.getByText(/Rung 1 of 5, 3 by 3/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /row 1, column 1/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /row 4/ })).toHaveCount(0);
  });

  test('/play/status/ can be answered by typing the code', async ({ page }) => {
    await page.goto('/play/status/');
    await page.getByRole('button', { name: 'Type the code' }).click();
    await expect(page.locator('#status-typed')).toBeVisible();
    await expect(page.getByText(/1xx/).first()).toBeVisible();
  });

  test('/play/bisect/ reads like a git session and marks commits that do not build', async ({ page }) => {
    await page.goto('/play/bisect/?c=20813.9');
    await expect(page.getByText('git bisect start').first()).toBeVisible();
    await expect(page.getByText(/Bisecting: \d+ revisions left/).first()).toBeVisible();
    await expect(page.getByText(/does not build/).first()).toBeVisible();
  });

  test('/play/untangle/ hint marks a port and costs ten seconds', async ({ page }) => {
    await page.goto('/play/untangle/?level=1&seed=7');
    const board = page.locator('[data-crossings]');
    await expect(board).toHaveAttribute('data-solved', 'false');
    await page.getByRole('button', { name: 'Hint' }).click();
    await expect(board).toHaveAttribute('data-hints', '1');
    await expect(page.getByText('0:10').first()).toBeVisible();
  });

  test('/play/on-call/ names the phase of the night', async ({ page }) => {
    await page.goto('/play/on-call/');
    await page.getByRole('button', { name: 'Start a shift' }).click();
    await expect(page.getByText('Quiet night').first()).toBeVisible();
  });

  test('/play/ping/ puts every answer on a scale', async ({ page }) => {
    await page.goto('/play/ping/');
    const lock = page.getByRole('button', { name: 'Lock in' });
    await expect(lock).toBeEnabled();
    await lock.click();
    await expect(page.getByText(/frames? at|mains cycle|around the equator|far side of the Earth|geostationary|Moon/).first()).toBeVisible();
    await expect(page.getByText(/sound in air travels/).first()).toBeVisible();
    await expect(page.getByText(/first byte needs at least three round trips/).first()).toBeVisible();
  });

  test('the new dailies honour challenge links for another day without writing storage', async ({ page }) => {
    const d = new Date();
    const yesterday = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000) - 1;
    const cases: [string, RegExp][] = [
      [`/play/bytes/?c=${yesterday}.40`, /Someone merged 40 GB on the board from .*Beat it\./],
      [`/play/cron/?c=${yesterday}.600`, /Someone matched .*Beat it\./],
      [`/play/type/?c=${yesterday}.1`, /Someone typed .*Beat it\./],
    ];
    for (const [path, banner] of cases) {
      await page.goto(path);
      // Bytes' fact strip is a note too; the banner is the one that says so.
      const note = page.getByRole('note').filter({ hasText: 'A challenge' });
      await expect(note).toBeVisible();
      await expect(note).toContainText(banner);
      const written = await page.evaluate((day) => {
        return Object.keys(localStorage).filter((k) => k.endsWith(`:${day}`));
      }, yesterday);
      expect(written).toEqual([]);
    }
  });

  test('site links navigate through the transition layer and the theme toggle still toggles', async ({ page }) => {
    await page.goto('/play/');
    await page.getByRole('link', { name: /\bPing\b/ }).first().click();
    await expect(page).toHaveURL(/\/play\/ping\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Ping' })).toBeVisible();
    // Back runs through the same layer, in reverse, and lands cleanly.
    await page.goBack();
    await expect(page).toHaveURL(/\/play\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.className)).toBe('');
    // The brand link goes home the same way.
    await page.getByRole('link', { name: 'Sagar Budhathoki' }).click();
    await expect(page).toHaveURL(/\/$/);
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.getByRole('button', { name: /Switch to/ }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
    await expect.poll(() => page.evaluate(() => document.documentElement.className)).toBe('');
  });

  test('sections reveal as they scroll into view and the page is complete without them', async ({ page }) => {
    await page.goto('/play/');
    await expect.poll(() => page.evaluate(() => 'revealReady' in document.documentElement.dataset)).toBe(true);
    const hidden = await page.evaluate(() => document.querySelectorAll('[data-reveal]:not([data-in])').length);
    expect(hidden).toBeGreaterThan(0);
    // scrollTo rather than a wheel event: mobile WebKit has no wheel.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-reveal]:not([data-in])').length)).toBe(0);
  });

  test('titles keep their spaces when split into words, and the cursor ring is desktop only', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Go on. Break it.');
    await page.goto('/play/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Play');
    await page.mouse.move(200, 300);
    const ring = await page.locator('.cursor-ring').count();
    expect(ring).toBe(isMobile ? 0 : 1);
    await expect(page.locator('.grain')).toHaveCount(1);
  });

  test('/play/ shows your year once a daily has been played, and a stored daily offers an image', async ({ page }) => {
    await page.goto('/play/');
    await page.evaluate(() => {
      const d = new Date();
      const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
      localStorage.setItem(`play:status:${day}`, JSON.stringify({ score: 7, picks: [404, 200, 301, 418, 500, 503, 429, 451] }));
      localStorage.setItem(`play:lights:${day - 1}`, JSON.stringify({ presses: 8, ms: 40000, par: 8 }));
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Your year' })).toBeVisible();
    // The numbers section counts the same two days, so match the year line's own tail.
    await expect(page.getByText(/2 days played, longest run/)).toBeVisible();
    await page.goto('/play/status/');
    await expect(page.getByRole('button', { name: 'Share as image' })).toBeVisible();
  });

  test('/ writes a postmortem for what you broke', async ({ page }) => {
    await page.goto('/');
    // The model may already have logged a line on load, so only the
    // enabled state after an action is asserted.
    const write = page.getByRole('button', { name: 'Write it up' });
    await page.getByRole('button', { name: /Kill a task/i }).first().click();
    await expect(write).toBeEnabled();
    await write.click();
    // One kill is not an incident, so this is the short "nothing broke"
    // write-up; it still carries the timeline and the downloads.
    await expect(page.getByRole('heading', { name: /Timeline/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download .md' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy markdown' })).toBeVisible();
  });

  test('/tools/ explains a cron expression', async ({ page }) => {
    await page.goto('/tools/');
    await expect(page.getByRole('heading', { level: 1, name: 'Tools' })).toBeVisible();
    await expect(page.getByText(/every 5 minutes/i).first()).toBeVisible();
  });
});

test.describe('learn', () => {
  test('/tools/ hashes text in the browser and lists the new tools', async ({ page }) => {
    await page.goto('/tools/');
    for (const name of ['dig, in the browser', 'Hashes and ids', 'Backoff calculator']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }
    await page.locator('#hash-input').fill('abc');
    await expect(page.getByText(/ba7816bf8f01cfea/).first()).toBeVisible();
  });

  test('/learn/ lists every page', async ({ page }) => {
    await page.goto('/learn/');
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    for (const name of ['This page, timed', 'The latency ladder', 'The nines', 'The handshake', 'Words we say on call']) {
      await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible();
    }
  });

  for (const slug of ['request', 'latency', 'nines', 'handshake', 'glossary']) {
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

test('cards say what the pointer does and the brand is set a letter at a time', async ({ page }) => {
  await page.goto('/play/');
  await expect(page.locator('[data-cursor="Play"]')).toHaveCount(10);
  await expect(page.getByRole('link', { name: 'Sagar Budhathoki' }).locator('span[class*="brandLetter"]')).toHaveCount(15);
});

test('lists cascade in as they come into view', async ({ page }) => {
  await page.goto('/work/');
  // The first cascading list sits under the overlap strip, below the fold
  // on most screens; bring it into view and it should come in.
  await page.locator('[data-cascade]').first().scrollIntoViewIfNeeded();
  const list = page.locator('[data-cascade][data-in]').first();
  await expect(list).toBeVisible();
  await expect(list.locator('> *').first()).toHaveAttribute('style', /--i/);
  await expect(list.locator('> *').first()).toHaveCSS('opacity', '1');
});

test('the postmortem carries a reading line along the top edge', async ({ page }) => {
  await page.goto('/writing/redis-keys-outage/');
  await expect(page.locator('[data-progress]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the tour drives itself: it loses Dublin, brings it back, and can be stopped', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Show me around' }).click();
  const bar = page.getByTestId('tour-bar');
  await expect(bar).toBeVisible();
  await expect(bar).toContainText('working model');
  // The second step presses Lose Dublin for real.
  await expect(bar).toContainText('standby goes dark', { timeout: 10_000 });
  await expect(page.getByText('dark', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await bar.getByRole('button', { name: 'Stop' }).click();
  await expect(bar).toHaveCount(0);
});

test('the map can be walked: a tap walks to a door, Enter goes in', async ({ page }) => {
  await page.goto('/map/');
  const plan = page.getByRole('application', { name: /floor plan you can walk/ });
  await expect(plan).toBeVisible();
  // The Work room is on the first row, in view before any walking.
  await plan.locator('[class*="roomBox"]').filter({ hasText: '/work' }).first().click();
  await expect(page.getByText(/By the door to Work\./)).toBeVisible({ timeout: 15_000 });
  await plan.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/work\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Work' })).toBeVisible();
});

test('the drill clock follows you to other pages while it runs', async ({ page }) => {
  await page.goto('/drill/');
  await page.getByTestId('drill-start').click();
  await page.goto('/learn/');
  const hud = page.getByRole('link', { name: /The drill, .* on the clock/ });
  await expect(hud).toBeVisible();
  await expect(hud).toContainText('0/5');
});

test('the postmortem replays its mechanism from the timeline rows and the buttons', async ({ page }) => {
  await page.goto('/writing/redis-keys-outage/');
  const panel = page.locator('[aria-label="The mechanism, replayed"]');
  await expect(panel).toHaveAttribute('data-stage', '0');
  await expect(panel.getByRole('button', { name: 'Outage' })).toBeVisible();
  // Scrolling the Outage row to the middle of the viewport drives the stage.
  await page.locator('li[data-stage="2"]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(panel).toHaveAttribute('data-stage', '2', { timeout: 5000 });
  await expect(panel.getByText('503')).toBeVisible();
  // The buttons take over.
  await panel.getByRole('button', { name: 'Minute 19' }).click();
  await expect(panel).toHaveAttribute('data-stage', '3');
  await expect(panel.getByText('Checkout timeouts bound the wait', { exact: false })).toBeVisible();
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

test.describe('offline', () => {
  // Registration itself is not tested: the worker registers on its own
  // against the export (localhost counts as secure) and every Playwright
  // context starts clean. The file and the fallback page are what the
  // deploy has to carry. `serve` and GitHub Pages label .js as
  // application/javascript; the dev route says text/javascript.
  test('/sw.js is the worker, stamped for this build, with the shell in it', async ({ request }) => {
    const res = await request.get('/sw.js');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/javascript/);
    const body = await res.text();
    expect(body).toMatch(/VERSION = "sb-\d+"/);
    expect(body).toContain('/play/ping/');
    expect(body).toContain('/offline/');
  });

  test('/offline/ says what still works and links to Play', async ({ page }) => {
    await page.goto('/offline/');
    await expect(page.getByRole('heading', { level: 1, name: 'Offline' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Play', exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Rack lights' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

test.describe('tools', () => {
  // Each utility also has a URL of its own, built from the same registry
  // as the hub. The hub keeps all twelve.
  test('/tools/dig/ is a page of its own with the hostname field', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const response = await page.goto('/tools/dig/');
    expect(response!.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'dig, in the browser' })).toBeVisible();
    await expect(page.getByLabel('Hostname, or an IP address for PTR')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'More tools' }).getByRole('link')).toHaveCount(11);
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });

  test('/tools/ports/?port=6379 answers redis from the query string', async ({ page }) => {
    await page.goto('/tools/ports/?port=6379');
    await expect(page.locator('#ports-input')).toHaveValue('6379');
    await expect(page.locator('#ports-results')).toContainText(/redis/i);
  });

  test('/tools/ still carries all twelve, each with a link to its own page', async ({ page }) => {
    await page.goto('/tools/');
    await expect(page.locator('main section[aria-labelledby]')).toHaveCount(12);
    await expect(page.getByRole('link', { name: /^Open on its own page/ })).toHaveCount(12);
    await page.locator('#backoff').getByRole('link', { name: /^Open on its own page/ }).click();
    await expect(page).toHaveURL(/\/tools\/backoff\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Backoff calculator' })).toBeVisible();
  });

  test('/sitemap.xml lists the tool pages', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('https://sagarbudhathoki.com/tools/backoff/');
  });
});

test.describe('the image', () => {
  const ALL = ['base', 'degree', 'ai-ml', 'cloudyfox', 'eventlogic', 'incident', 'dr', 'watch', 'python', 'pipelines', 'agents', 'cmd'];

  test('/me/ draws the pull log and the base layer arrives on its own', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/me/');
    await expect(page.getByRole('heading', { level: 1, name: 'sagar:latest' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Layers' }).getByRole('listitem')).toHaveCount(12);
    await expect(page.getByRole('img', { name: /halftone portrait/ })).toBeVisible();
    // The base layer comes a few seconds after the first page, announced
    // by the toast and marked in the log.
    await expect(page.getByText('Pulling from sagar/budhathoki', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Eleven more are in the rooms.')).toBeVisible({ timeout: 10_000 });
    // One layer, one piece of the photograph developed over the halftone.
    await expect(page.locator('[data-tile][data-on]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('/work/ pulls the Cloudyfox layer after a moment on the page', async ({ page }) => {
    await page.goto('/work/');
    await expect(page.getByText(/COPY --from=cloudyfox/).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/first DevOps role, at Cloudyfox/).first()).toBeVisible();
  });

  test('a complete image runs and shows the photograph', async ({ page }) => {
    await page.addInitScript((ids) => {
      localStorage.setItem('site:image', JSON.stringify(ids));
    }, ALL);
    await page.goto('/me/');
    await expect(page.getByText('Downloaded newer image for sagar:latest')).toBeVisible();
    await expect(page.locator('[data-tile][data-on]')).toHaveCount(12);
    await page.getByRole('button', { name: 'docker run sagar:latest' }).click();
    await expect(page.getByText(/\[status\] open to remote senior/)).toBeVisible();
    await expect(page.locator('[data-running]')).toHaveCount(1);
    await page.getByRole('button', { name: 'docker stop sagar' }).click();
    await expect(page.locator('[data-running]')).toHaveCount(0);
  });

  test('the home page peeks at the image and the index knows it', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 2, name: 'The image' })).toBeVisible();
    await expect(page.getByRole('link', { name: /See the pull log|Run the image/ })).toBeVisible();
    const index = await request.get('/search.json');
    expect(index.ok()).toBeTruthy();
    const body = (await index.json()) as { items: { href: string }[] };
    expect(body.items.some((i) => i.href === '/me')).toBeTruthy();
    const sitemap = await request.get('/sitemap.xml');
    expect(await sitemap.text()).toContain('https://sagarbudhathoki.com/me/');
  });

  test('the terminal pulls its own layer', async ({ page }) => {
    const vp = page.viewportSize();
    await page.goto('/terminal/');
    if (vp && vp.width < 768) {
      const input = page.getByLabel('Terminal command input');
      await input.waitFor({ state: 'visible', timeout: 15000 });
      await input.fill('docker pull sagar:latest');
      await page.getByRole('button', { name: 'Run command' }).click();
    } else {
      const xterm = page.locator('.xterm');
      await xterm.waitFor({ state: 'visible', timeout: 15000 });
      await xterm.click();
      await page.keyboard.type('docker pull sagar:latest');
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('.xterm')).toContainText(/Pull complete/, { timeout: 10_000 });
    await expect(page.locator('.xterm')).toContainText(/of 12 layers/, { timeout: 10_000 });
  });
});

test.describe('the drill', () => {
  test('/drill/ starts a clock and steps complete from other rooms', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/drill/');
    await expect(page.getByRole('heading', { level: 1, name: 'A pager goes off' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveCount(5);
    await page.getByTestId('drill-start').click();
    await expect(page.getByTestId('drill-time')).toBeVisible();
    // The clock is a split-flap: one rolling column per digit.
    await expect(page.getByTestId('drill-time').locator('.odo-col').first()).toBeVisible();
    // The dig tool and the terminal announce a resolved name this way.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('sb:drill', { detail: 'dns' })));
    await expect(page.locator('[data-step="dns"][data-done]')).toHaveCount(1);
    await expect(page.getByText(/Step 1 of 5: check dns/)).toBeVisible();
    // Reading the postmortem is a room.
    await page.goto('/writing/redis-keys-outage/');
    await expect(page.getByText(/Step 2 of 5: read the real one/)).toBeVisible({ timeout: 10_000 });
    await page.goto('/drill/');
    await expect(page.locator('[data-step="read"][data-done]')).toHaveCount(1);
    await expect(page.getByText('2 of 5 steps done.')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the terminal knows the drill', async ({ page }) => {
    const vp = page.viewportSize();
    await page.goto('/terminal/');
    if (vp && vp.width < 768) {
      const input = page.getByLabel('Terminal command input');
      await input.waitFor({ state: 'visible', timeout: 15000 });
      await input.fill('drill');
      await page.getByRole('button', { name: 'Run command' }).click();
    } else {
      const xterm = page.locator('.xterm');
      await xterm.waitFor({ state: 'visible', timeout: 15000 });
      await xterm.click();
      await page.keyboard.type('drill');
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('.xterm')).toContainText(/Take the page/, { timeout: 10_000 });
  });
});

// /status reads two logs over the network in the browser: the probe log
// from the repository's status branch and the deploy log from the Actions
// API. Both are routed to fixtures here, so the arithmetic is what is
// tested, not GitHub.
test.describe('status', () => {
  // Once the service worker controls a page, WebKit sends its fetches through
  // the worker process, where Playwright cannot route them; the worker passes
  // cross-origin requests straight through in production, so block it here.
  test.use({ serviceWorkers: 'block' });
  // GitHub's status page, healthy, for every test here: the line on the page
  // reads it, and the tests should never reach the real one.
  test.beforeEach(async ({ page }) => {
    await page.route('https://www.githubstatus.com/**', (r) => {
      const u = r.request().url();
      const body = u.includes('components')
        ? JSON.stringify({ components: ['Pages', 'Actions', 'Packages', 'API Requests', 'Git Operations', 'Issues'].map((name) => ({ name, status: 'operational' })) })
        : JSON.stringify({ page: { updated_at: new Date().toISOString() }, status: { indicator: 'none', description: 'All Systems Operational' } });
      return r.fulfill({ status: 200, contentType: 'application/json', body });
    });
  });
  const now = Math.floor(Date.now() / 1000);
  const points = Array.from({ length: 200 }, (_, i) => [now - (199 - i) * 900, i === 50 ? 503 : 200, 100 + (i % 7) * 5, 240]);
  const log = { v: 1, interval: 900, from: 'a GitHub-hosted runner', paths: ['/', '/play/', '/search.json'], points, fails: [[now - 149 * 900, '/play/', 503]] };
  const probeLog = JSON.stringify(log);

  test('one failed probe out of two hundred burns fifteen minutes of the budget', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: probeLog }));
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limited"}' }));
    await page.goto('/status/');
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log', { timeout: 10_000 });
    await expect(page.getByTestId('status-now')).toContainText('Up');
    await expect(page.getByTestId('status-availability')).toContainText('99.5');
    await expect(page.getByTestId('status-budget')).toContainText('28.2 min');
    await expect(page.getByTestId('status-strip')).toHaveAttribute('aria-label', /1 day had a failed probe/);
    // The deploy log fell back to the build snapshot, and says so.
    await expect(page.getByText('The deploy log could not be fetched just now', { exact: false })).toBeVisible();
    await expect(page.getByTestId('status-runs').locator('li').first()).toContainText(/deployed|failed/);
    await expect(page.getByTestId('dora-lead')).toContainText(/min|s/);
  });

  test('before the first probe the page says so, and the home line still says something true', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'Not Found' }));
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));
    await page.goto('/status/');
    await expect(page.getByTestId('status-source')).toContainText('has not written its first log yet', { timeout: 10_000 });
    // With no log the tile shows the build snapshot when there is one, else
    // says there is nothing yet; both are true.
    await expect(page.getByTestId('status-now')).toContainText(/No probe yet|Up|Down/);
    await page.goto('/');
    await expect(page.getByTestId('status-line')).toContainText(/last deploy took|has an SLO|over thirty days/);
    await expect(page.getByTestId('status-line').getByRole('link', { name: 'Status' })).toBeVisible();
  });

  test('the home line corrects itself from the probe log, and says when a browser last walked the site', async ({ page }) => {
    const walk = JSON.stringify({ v: 1, runs: [{ at: new Date((now - 720) * 1000).toISOString(), sha: 'abc', journeys: [], passed: 6, total: 6, issue: null }] });
    await page.route('https://raw.githubusercontent.com/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().includes('journeys') ? walk : probeLog }),
    );
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));
    await page.goto('/');
    await expect(page.getByTestId('status-line')).toContainText('Up. 99.50% over thirty days', { timeout: 10_000 });
    await expect(page.getByTestId('status-line')).toContainText('28.2 of 43.2 min');
    // The fixture's clock is taken when the file loads; a long suite drifts it.
    await expect(page.getByTestId('status-walk')).toContainText(/walked this site \d+ min ago, and everything worked/);
  });

  test('the strip can be scrubbed: the tiles roll back to the chosen day', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'keyboard scrubbing is a desktop check');
    await page.route('https://raw.githubusercontent.com/**', raw);
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));
    await page.goto('/status/');
    await expect(page.getByTestId('status-source')).toContainText('Live from the probe log', { timeout: 10_000 });
    const strip = page.getByTestId('status-strip');
    await expect(page.getByTestId('status-scrub')).toContainText('Point at a day');
    await strip.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(strip).toHaveAttribute('data-scrubbing', '');
    await expect(page.getByTestId('status-scrub')).toContainText('As of');
    await expect(page.getByTestId('status-scrub')).toContainText('Release to return to now');
    await expect(page.getByTestId('status-availability')).toContainText('as of');
    await page.keyboard.press('Escape');
    await expect(strip).not.toHaveAttribute('data-scrubbing', '');
    await expect(page.getByTestId('status-scrub')).toContainText('Point at a day');
  });

  // The GitHub API, as the page sees it: a deploy in flight on top of two
  // finished ones, its job steps half way through, and one closed incident.
  const iso = (secondsAgo: number) => new Date((now - secondsAgo) * 1000).toISOString();
  const run = (id: number, status: string, conclusion: string | null, startedAgo: number, msg: string, sha: string, branch = 'main') => ({
    id,
    run_number: id,
    status,
    conclusion,
    head_branch: branch,
    run_started_at: iso(startedAgo),
    created_at: iso(startedAgo + 5),
    updated_at: status === 'completed' ? iso(startedAgo - 270) : iso(0),
    head_sha: sha,
    html_url: `https://github.com/sbmagar13/sbmagar13.github.io/actions/runs/${id}`,
    head_commit: { message: msg, timestamp: iso(startedAgo + 40) },
  });
  const runsJson = JSON.stringify({
    workflow_runs: [
      run(999, 'in_progress', null, 120, 'Ship the image', 'abc1234def5678abc1234def5678abc1234def56'),
      run(998, 'completed', 'success', 86_400, 'Yesterday', '1111111aaaaaaa1111111aaaaaaa1111111aaaaa'),
      run(997, 'completed', 'failure', 172_800, 'The day before', '2222222bbbbbbb2222222bbbbbbb2222222bbbbb'),
      run(996, 'completed', 'success', 180_000, 'Put the previous commit back', '3333333ccccccc3333333ccccccc3333333ccccc', 'rollback'),
    ],
  });
  const jobsJson = JSON.stringify({
    jobs: [
      {
        name: 'build-and-deploy',
        status: 'in_progress',
        conclusion: null,
        steps: [
          { name: 'Checkout', status: 'completed', conclusion: 'success', started_at: iso(118), completed_at: iso(112) },
          { name: 'Setup Node.js', status: 'completed', conclusion: 'success', started_at: iso(112), completed_at: iso(100) },
          { name: 'Install dependencies', status: 'completed', conclusion: 'success', started_at: iso(100), completed_at: iso(40) },
          { name: 'Build', status: 'in_progress', conclusion: null, started_at: iso(40), completed_at: null },
          { name: 'Smoke tests against the build', status: 'queued', conclusion: null },
          { name: 'Deploy', status: 'queued', conclusion: null },
        ],
      },
    ],
  });
  const incident = (n: number, openedAgo: number, closedAgo: number | null) => ({
    number: n,
    title: `Probe failed: /play/ 503 (${iso(openedAgo).slice(11, 16)} UTC)`,
    created_at: iso(openedAgo),
    closed_at: closedAgo === null ? null : iso(closedAgo),
    html_url: `https://github.com/sbmagar13/sbmagar13.github.io/issues/${n}`,
    labels: [{ name: 'incident' }],
  });
  const api = (issues: unknown[]) => (r: import('@playwright/test').Route) => {
    const u = r.request().url();
    const body = u.includes('/actions/runs/999/jobs') ? jobsJson : u.includes('/workflows/deploy.yml/runs') ? runsJson : u.includes('/issues') ? JSON.stringify(issues) : '{}';
    return r.fulfill({ status: 200, contentType: 'application/json', body });
  };

  // The quality log: two measurements, the newest a point better on home.
  const lh = (perf: number, a11y = 100) => ({ perf, a11y, bp: 100, seo: 100, fcp: 1200, lcp: 2600, tbt: 110, cls: 0 });
  const qualityLog = JSON.stringify({
    v: 1,
    runs: [
      { sha: '1111111aaaaaaa1111111aaaaaaa1111111aaaaa', at: iso(86_400), lighthouse: { '/': lh(90), '/status/': lh(92) }, axe: { pages: 67, failed: 0, violations: { critical: 0, serious: 0, moderate: 0, minor: 0 }, items: [] } },
      { sha: '24305a58208fe599c2c724b404829a2c73cee011', at: iso(600), lighthouse: { '/': lh(93), '/status/': lh(94), '/work/': lh(89, 98) }, axe: { pages: 67, failed: 1, violations: { critical: 0, serious: 1, moderate: 0, minor: 0 }, items: [{ path: '/play/', id: 'color-contrast', impact: 'serious', nodes: 2 }] }, issue: { n: 12, url: 'https://github.com/sbmagar13/sbmagar13.github.io/issues/12' } },
    ],
  });
  const raw = (r: import('@playwright/test').Route) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().includes('quality') ? qualityLog : probeLog });

  test('the quality section shows the newest measurement, the trend, and what GitHub says about itself', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', raw);
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, body: '{}' }));
    await page.goto('/status/');
    await expect(page.getByTestId('quality-source')).toContainText('live from the quality log', { timeout: 10_000 });
    await expect(page.getByTestId('quality-perf')).toContainText('93');
    await expect(page.getByTestId('quality-a11y')).toContainText('98');
    await expect(page.getByTestId('quality-axe')).toContainText('1');
    await expect(page.getByTestId('quality-axe')).toContainText('1 serious');
    await expect(page.getByTestId('quality-table').locator('tbody tr')).toHaveCount(3);
    await expect(page.getByTestId('quality-axe-items')).toContainText('color-contrast on /play/');
    await expect(page.getByTestId('quality-source')).toContainText('24305a5');
    await expect(page.getByRole('img', { name: /Home page performance over the last 2 deploys/ })).toBeVisible();
    await expect(page.getByTestId('quality-issue')).toHaveText('#12');
    const up = page.getByTestId('status-upstream');
    await expect(up).toHaveAttribute('data-state', 'none');
    await expect(up).toContainText('all systems operational');
    await expect(up).toContainText('Pages operational');
  });

  test('a deploy in flight shows its steps, and a closed incident shows its duration', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', raw);
    await page.route('https://api.github.com/**', api([incident(7, 3 * 86_400, 3 * 86_400 - 1800)]));
    await page.goto('/status/');
    const deploying = page.getByTestId('status-deploying');
    await expect(deploying).toContainText('Deploying now', { timeout: 10_000 });
    await expect(deploying).toContainText('Ship the image');
    await expect(deploying).toContainText('abc1234');
    const steps = page.getByTestId('status-steps');
    await expect(steps.locator('li')).toHaveCount(6);
    await expect(steps.locator('li[data-state="running"]')).toContainText('Build');
    await expect(steps.locator('li[data-state="done"]')).toHaveCount(3);
    await expect(deploying).toContainText('step 4 of 6');
    await expect(page.getByTestId('status-runs').locator('li').nth(2)).toContainText('rolled back');
    await expect(page.getByTestId('status-policy')).toContainText('[budget]');
    const incidents = page.getByTestId('status-incidents');
    await expect(incidents.locator('li')).toHaveCount(1);
    await expect(incidents).toContainText('#7');
    await expect(incidents).toContainText('30 min 0 s');
    await expect(incidents).toContainText('closed');
    await expect(page.getByText('Live from the issue tracker.')).toBeVisible();
  });

  test('when the probe says down, the status page and the home line name the open incident', async ({ page }) => {
    const downPoints = [...points.slice(0, -1), [now, 503, 0, 0]];
    const downLog = JSON.stringify({ ...log, points: downPoints });
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: downLog }));
    await page.route('https://api.github.com/**', api([incident(9, 2400, null), incident(7, 3 * 86_400, 3 * 86_400 - 1800)]));
    await page.goto('/status/');
    await expect(page.getByTestId('status-now')).toContainText('Down', { timeout: 10_000 });
    await expect(page.getByTestId('status-now')).toContainText('incident #9');
    const incidents = page.getByTestId('status-incidents');
    await expect(incidents.locator('li[data-open]')).toContainText('#9');
    await expect(incidents.locator('li[data-open]')).toContainText(/4\d min \d+ s so far/);
    await page.goto('/');
    await expect(page.getByTestId('status-line')).toContainText('Down. Incident #9 is open', { timeout: 10_000 });
    await expect(page.getByTestId('status-line')).toContainText('so far');
  });
});
