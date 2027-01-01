import { test, expect, type Page } from '@playwright/test';
import { parseEdge, fmtAge } from '../src/lib/trace';

// /trace: the path a request took, read from the headers Fastly and GitHub
// Pages put on the response. The static server behind these tests adds no
// such headers, so the edge is faked by answering the page's one HEAD
// request ourselves; the no-edge case is the server as it is.

const HIT_HEADERS = {
  'x-served-by': 'cache-fra-eddf8230100-FRA',
  'x-cache': 'HIT',
  'x-cache-hits': '3',
  age: '240',
  'x-timer': 'S1798682891.429478,VS0,VE1',
  'x-github-edge-region': 'westeurope',
  'x-fastly-request-id': 'aec59a957fb99e2c93409279a59ef4937e2e6f87',
  'x-github-request-id': '8806:3A5E91:1DCFC1:222FDF:6B35B90A',
  via: '1.1 varnish',
  server: 'GitHub.com',
};

const SHIELD_HEADERS = {
  ...HIT_HEADERS,
  'x-served-by': 'cache-iad-kiad7000111-IAD, cache-bom-vanm7210025-BOM',
  'x-cache': 'MISS, MISS',
  'x-cache-hits': '0, 0',
  age: '0',
  'x-timer': 'S1798682891.429478,VS0,VE399',
  'x-github-edge-region': 'centralindia',
};

// Answer the page's HEAD for itself with the given headers; everything
// else goes to the real static server.
async function fakeEdge(page: Page, headers: Record<string, string>) {
  await page.route(
    (url) => url.pathname === '/trace/',
    async (route) => {
      if (route.request().method() === 'HEAD') {
        await route.fulfill({ status: 200, headers });
        return;
      }
      await route.continue();
    },
  );
}

test.describe('trace', () => {
  test.use({ serviceWorkers: 'block' });

  test('a hit at Frankfurt: the edge row, the facts, the map label', async ({ page }) => {
    await fakeEdge(page, HIT_HEADERS);
    await page.goto('/trace/');
    await expect(page.getByRole('heading', { level: 1, name: /Your request, traced/ })).toBeVisible();
    const state = page.getByTestId('trace-state');
    await expect(state).toHaveAttribute('data-state', 'edge');
    await expect(page.getByTestId('trace-edge')).toContainText('Frankfurt');
    const facts = page.getByTestId('trace-facts');
    await expect(facts).toContainText(/hit/i);
    await expect(facts).toContainText('4 min');
    await expect(facts).toContainText('westeurope');
    await expect(facts).toContainText('aec59a957fb99e2c93409279a59ef4937e2e6f87');
    const map = page.getByTestId('trace-map');
    await expect(map).toBeVisible();
    await expect(map.getByText('Frankfurt', { exact: true })).toBeVisible();
    await expect(page.getByTestId('trace-origin-arc')).toHaveCount(0);
  });

  test('no Fastly headers: the page says so and still shows the browser side', async ({ page }) => {
    await page.goto('/trace/');
    const state = page.getByTestId('trace-state');
    await expect(state).toHaveAttribute('data-state', 'no-edge');
    await expect(state).toContainText("did not come through Fastly's edge");
    const hops = page.getByTestId('trace-hops');
    await expect(hops).toContainText('You');
    await expect(page.getByTestId('trace-you')).toContainText('round trip');
    await expect(page.getByTestId('trace-facts')).toContainText('Protocol');
    await expect(page.getByRole('button', { name: 'Trace again' })).toBeVisible();
  });

  test('a miss through a shield: Mumbai at the edge, Ashburn as the shield, the origin asked', async ({ page }) => {
    await fakeEdge(page, SHIELD_HEADERS);
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', 'edge');
    await expect(page.getByTestId('trace-edge')).toContainText('Mumbai');
    const facts = page.getByTestId('trace-facts');
    await expect(facts).toContainText('Ashburn');
    await expect(facts).toContainText('the origin was asked');
    await expect(facts).toContainText('399 ms');
    await expect(page.getByTestId('trace-origin-arc')).toBeAttached();
    await expect(page.getByTestId('trace-map').getByText('Pune', { exact: true })).toBeVisible();
  });

  test('Trace again repeats the request', async ({ page }) => {
    let heads = 0;
    await page.route(
      (url) => url.pathname === '/trace/',
      async (route) => {
        if (route.request().method() === 'HEAD') {
          heads += 1;
          await route.fulfill({ status: 200, headers: HIT_HEADERS });
          return;
        }
        await route.continue();
      },
    );
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', 'edge');
    expect(heads).toBe(1);
    await page.getByRole('button', { name: 'Trace again' }).click();
    await expect(page.getByTestId('trace-state')).toContainText('2 times');
    expect(heads).toBe(2);
  });

  test('nothing scrolls sideways', async ({ page }) => {
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', /edge/);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});

// The packet on the map needs a placed visitor and an edge far enough away
// for an arc, so these pin the clock to Kathmandu.
test.describe('trace, the packet', () => {
  test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Kathmandu' });

  test('a packet rides the arc once the edge answers, for the measured round trip', async ({ page }) => {
    await fakeEdge(page, HIT_HEADERS);
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', 'edge');
    const packet = page.getByTestId('trace-packet');
    await expect(packet).toBeAttached();
    await expect(packet).toHaveAttribute('aria-hidden', 'true');
    const motion = packet.locator('animateMotion');
    await expect(motion).toHaveAttribute('path', /^M/);
    await expect(motion).toHaveAttribute('begin', 'indefinite');
    const dur = Number((await motion.getAttribute('dur'))?.replace('ms', ''));
    expect(dur).toBeGreaterThanOrEqual(900);
    expect(dur).toBeLessThanOrEqual(2600);
  });

  test('on a miss the packet goes on to the origin: its path is longer than the arc to the edge', async ({ page }) => {
    await fakeEdge(page, SHIELD_HEADERS);
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', 'edge');
    await expect(page.getByTestId('trace-origin-arc')).toBeAttached();
    const path = await page.getByTestId('trace-packet').locator('animateMotion').getAttribute('path');
    // Out and back along two legs: more points than the single arc's out and back.
    expect((path ?? '').split('L').length).toBeGreaterThan(2 * 49);
  });

  test('under reduced motion there is no packet at all, and the arc is still drawn', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await fakeEdge(page, HIT_HEADERS);
    await page.goto('/trace/');
    await expect(page.getByTestId('trace-state')).toHaveAttribute('data-state', 'edge');
    await expect(page.getByTestId('trace-map').getByText('Frankfurt', { exact: true })).toBeVisible();
    await expect(page.getByTestId('trace-packet')).toHaveCount(0);
  });
});

test.describe('parseEdge', () => {
  test('reads a plain hit', () => {
    const e = parseEdge((n) => HIT_HEADERS[n as keyof typeof HIT_HEADERS] ?? null);
    expect(e.present).toBe(true);
    expect(e.pop?.code).toBe('FRA');
    expect(e.pop?.city).toBe('Frankfurt');
    expect(e.shield).toBeNull();
    expect(e.cache).toBe('hit');
    expect(e.hits).toBe(3);
    expect(e.age).toBe(240);
    expect(e.edgeMs).toBe(1);
    expect(e.githubRegion?.city).toBe('Netherlands');
    expect(e.viaVarnish).toBe(true);
    expect(fmtAge(e.age)).toBe('4 min old');
  });

  test('takes the last node as the edge and the earlier one as the shield', () => {
    const e = parseEdge((n) => SHIELD_HEADERS[n as keyof typeof SHIELD_HEADERS] ?? null);
    expect(e.pop?.code).toBe('BOM');
    expect(e.pop?.city).toBe('Mumbai');
    expect(e.shield?.code).toBe('IAD');
    expect(e.shield?.city).toBe('Ashburn');
    expect(e.cache).toBe('miss');
    expect(e.edgeMs).toBe(399);
    expect(e.githubRegion?.name).toBe('centralindia');
  });

  test('keeps an unknown code and region without a position', () => {
    const e = parseEdge((n) =>
      n === 'x-served-by' ? 'cache-xyz-1234-XYZ' : n === 'x-github-edge-region' ? 'marscentral' : null,
    );
    expect(e.pop?.code).toBe('XYZ');
    expect(e.pop?.city).toBe('XYZ');
    expect(e.pop?.pos).toBeNull();
    expect(e.pop?.known).toBe(false);
    expect(e.githubRegion?.city).toBe('marscentral');
    expect(e.githubRegion?.pos).toBeNull();
    expect(e.cache).toBe('unknown');
  });

  test('sees no edge when the headers are absent', () => {
    const e = parseEdge(() => null);
    expect(e.present).toBe(false);
    expect(e.pop).toBeNull();
    expect(e.edgeMs).toBeNull();
    expect(e.age).toBeNull();
  });
});
