import { test, expect, type Page } from '@playwright/test';

// /machines: every machine-readable surface of the site, each with its curl
// and a Try it button that runs the request from the browser. The same-
// origin rows are asserted against the static server as it is; the GitHub
// mirror is routed to a fixture so the rendering is what is tested, not
// GitHub. The terminal's curl goes through the same allow list.

const ROWS = 20;

const PROBE_LOG = {
  v: 1,
  interval: 900,
  from: 'a GitHub-hosted runner',
  paths: ['/', '/play/', '/search.json'],
  points: [[1798682400, 200, 120, 260]],
  fails: [],
};

function tryButton(page: Page, n: number) {
  return page.getByTestId(`machines-row-${n}`).getByRole('button', { name: /^Try / });
}

test.describe('machines', () => {
  test.use({ serviceWorkers: 'block' });

  test('/machines/ lists eighteen rows, the first one for the search index', async ({ page }) => {
    await page.goto('/machines/');
    await expect(page.getByRole('heading', { level: 1, name: /For machines/ })).toBeVisible();
    await expect(page.getByTestId('machines-list').locator('[data-testid^="machines-row-"]')).toHaveCount(ROWS);
    await expect(page.getByTestId('machines-row-1')).toContainText('curl https://sagarbudhathoki.com/search.json');
    // The two rows without a fetchable thing have no Try it.
    await expect(tryButton(page, 17)).toHaveCount(0);
    await expect(tryButton(page, 18)).toHaveCount(0);
  });

  test('Try it on /version.json shows the status, the type and the sha', async ({ page }) => {
    await page.goto('/machines/');
    const button = tryButton(page, 4);
    await expect(button).toHaveAccessibleName('Try /version.json');
    await button.click();
    const block = page.getByTestId('machines-response-4');
    await expect(block).toContainText('HTTP 200');
    await expect(block).toContainText('application/json');
    await expect(block).toContainText('sha');
  });

  test('Try it on the probe log shows the fixture, and says 404 plainly when there is none', async ({ page }) => {
    await page.route('https://raw.githubusercontent.com/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PROBE_LOG) }),
    );
    await page.goto('/machines/');
    const block = page.getByTestId('machines-response-12');
    await expect(block).toContainText('Nothing fetched yet');
    await tryButton(page, 12).click();
    await expect(block).toContainText('HTTP 200');
    await expect(block).toContainText('"interval":900');

    await page.unroute('https://raw.githubusercontent.com/**');
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'Not Found' }));
    await tryButton(page, 12).click();
    await expect(block).toContainText('HTTP 404');
    await expect(block).not.toContainText('"interval"');
  });

  test('/openapi.json is an OpenAPI 3.1 document with the surfaces in it', async ({ request }) => {
    const res = await request.get('/openapi.json');
    expect(res.status()).toBe(200);
    const doc = (await res.json()) as {
      openapi: string;
      info: { version: string; title: string };
      paths: Record<string, { get?: { operationId?: string } }>;
    };
    expect(doc.openapi.startsWith('3.1')).toBe(true);
    expect(doc.info.title).toContain('for machines');
    expect(doc.info.version).toMatch(/^([0-9a-f]{7}|dev)$/);
    expect(doc.paths['/search.json'].get).toBeTruthy();
    expect(doc.paths['/resume.json'].get).toBeTruthy();
    expect(doc.paths['/status/probes.json'].get).toBeTruthy();
    expect(Object.keys(doc.paths)).toHaveLength(18);
  });

  test('the terminal has curl: headers, a body, and an allow list', async ({ page }) => {
    const vp = page.viewportSize();
    const mobile = !!vp && vp.width < 768;
    await page.goto('/terminal/');
    const xterm = page.locator('.xterm');

    const run = async (line: string) => {
      if (mobile) {
        const input = page.getByLabel('Terminal command input');
        await input.waitFor({ state: 'visible', timeout: 15000 });
        await input.fill(line);
        await page.getByRole('button', { name: 'Run command' }).click();
      } else {
        await xterm.waitFor({ state: 'visible', timeout: 15000 });
        await xterm.click();
        await page.keyboard.type(line);
        await page.keyboard.press('Enter');
      }
    };

    await run('curl -I /version.json');
    await expect(xterm).toContainText(/HTTP\/2 200/, { timeout: 15_000 });
    await expect(xterm).toContainText(/content-type/i);

    await run('curl /version.json');
    await expect(xterm).toContainText(/"sha"/, { timeout: 15_000 });

    await run('curl https://example.com/');
    await expect(xterm).toContainText(/this shell only reaches this site and its two GitHub mirrors/, {
      timeout: 15_000,
    });
  });

  test('mobile: the page has no horizontal scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    await page.goto('/machines/');
    await expect(page.getByTestId('machines-row-18')).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});
