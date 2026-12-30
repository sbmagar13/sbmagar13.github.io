import { test, expect } from '@playwright/test';

// The overlap strip on /work/ and the resume for machines. The strip's
// rows and sentence only exist after mount, so every check waits on the
// computed sentence first.

test.describe('the overlap', () => {
  test('/work/ draws the rows and computes the sentence', async ({ page }) => {
    await page.goto('/work/');
    await expect(page.getByRole('heading', { level: 2, name: 'The overlap' })).toBeVisible();
    const sentence = page.getByTestId('overlap-sentence');
    await expect(sentence).toContainText('overlaps');
    await expect(sentence).toContainText(/\d+ h \d+ min/);
    // Three fixed cities plus the visitor, or three when the visitor is in
    // one of them.
    const rows = await page.getByTestId('overlap-row').count();
    expect([3, 4]).toContain(rows);
  });

  test.describe('from Kathmandu', () => {
    test.use({ timezoneId: 'Asia/Kathmandu' });

    test('the sentence does not compare the visitor with Kathmandu', async ({ page }) => {
      await page.goto('/work/');
      const sentence = page.getByTestId('overlap-sentence');
      await expect(sentence).toContainText('overlaps');
      await expect(sentence).not.toContainText("Kathmandu's");
      await expect(sentence).toContainText("Stockholm's");
      // The visitor shares the Kathmandu row instead of getting a fourth.
      await expect(page.getByText('You, also in Kathmandu')).toBeVisible();
      await expect(page.getByTestId('overlap-row')).toHaveCount(3);
    });
  });
});

test.describe('the resume for machines', () => {
  test('/resume.json parses as a JSON Resume', async ({ request }) => {
    const res = await request.get('/resume.json');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/json/);
    const body = (await res.json()) as {
      basics: { name: string };
      work: unknown[];
    };
    expect(body.basics.name).toBe('Sagar Budhathoki');
    expect(body.work.length).toBeGreaterThanOrEqual(1);
  });

  test('/resume.txt is plain text in 78 columns', async ({ request }) => {
    const res = await request.get('/resume.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toMatch(/text\/plain/);
    const text = await res.text();
    expect(text).toContain('EXPERIENCE');
    for (const line of text.split('\n')) {
      expect(line.length, `line over 78 columns: ${line}`).toBeLessThanOrEqual(78);
      expect(line, `non-ASCII in: ${line}`).toMatch(/^[\x20-\x7E]*$/);
    }
  });
});
