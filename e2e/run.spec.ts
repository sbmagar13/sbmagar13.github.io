import { test, expect } from '@playwright/test';

// /run: the site as a container image. The page is static, the sha is
// rendered at build time from the deploy snapshot, and the manifest is a
// file in public/, so everything here can be asserted against the export.

const IMAGE = 'ghcr.io/sbmagar13/sagarbudhathoki.com';
const BLOCKS = ['docker', 'pinned', 'k8s', 'verify', 'source'];

test.describe('run', () => {
  test('/run/ renders the heading and the five command blocks', async ({ page }) => {
    await page.goto('/run/');
    await expect(page.getByRole('heading', { level: 1, name: /This site ships as an image/ })).toBeVisible();
    for (const id of BLOCKS) {
      await expect(page.getByTestId(`run-cmd-${id}`)).toBeVisible();
    }
    await expect(page.getByTestId('run-cmd-docker')).toContainText(IMAGE);
    await expect(page.getByTestId('run-cmd-docker')).toContainText('docker run --rm -p 8080:8080');
  });

  test('the pinned block shows a seven-character commit tag', async ({ page }) => {
    await page.goto('/run/');
    await expect(page.getByTestId('run-cmd-pinned')).toContainText(/:[0-9a-f]{7}\b/);
  });

  test('/k8s.yaml is served by the site and locks the container down', async ({ request }) => {
    const res = await request.get('/k8s.yaml');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain(IMAGE);
    expect(body).toContain('readOnlyRootFilesystem: true');
    expect(body).toContain('kind: Deployment');
    expect(body).toContain('kind: Service');
  });

  test('the Copy button on the docker block says Copied after a click', async ({ page, context }) => {
    // Clipboard permissions are a Chromium thing; where granting them
    // throws (WebKit, Firefox) the button is only asserted to exist.
    let granted = true;
    try {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    } catch {
      granted = false;
    }
    await page.goto('/run/');
    const button = page.getByTestId('run-copy-docker');
    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName('Copy the docker command');
    if (!granted) return;
    await button.click();
    await expect(button).toHaveText('Copied');
    await expect(page.evaluate(() => navigator.clipboard.readText())).resolves.toContain(IMAGE);
  });

  test('mobile: the page has no horizontal scroll', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    await page.goto('/run/');
    await expect(page.getByTestId('run-cmd-source')).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});
