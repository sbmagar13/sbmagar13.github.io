import { test, expect } from '@playwright/test';
import { formatDrafted, monthLabel, stripDecisions, stripTitle } from '../src/lib/reports';

// /reports: the monthly reviews. The draft is in src/data/reports.json at
// build time and rendered into the export, so everything here is asserted
// against the static pages. The export carries the December 2026 draft and
// no notes file for it yet.

const MONTH = '2026-12';

test.describe('reports', () => {
  test('/reports/ lists December 2026 with a link to its review', async ({ page }) => {
    await page.goto('/reports/');
    await expect(page.getByRole('heading', { level: 1, name: /The monthly review/ })).toBeVisible();
    const row = page.getByTestId('reports-row').filter({ hasText: 'December 2026' });
    await expect(row).toHaveCount(1);
    const link = row.getByRole('link', { name: 'December 2026' });
    await expect(link).toHaveAttribute('href', `/reports/${MONTH}/`);
    await expect(row).toContainText(/drafted \d{1,2} \w{3} \d{4}, \d{2}:\d{2} UTC/);
    await expect(row).toContainText('no decisions yet');
  });

  test(`/reports/${MONTH}/ renders the draft: title, sections, the table, and no decisions yet`, async ({ page }) => {
    await page.goto(`/reports/${MONTH}/`);
    await expect(page.getByRole('heading', { level: 1, name: 'December 2026' })).toBeVisible();

    const body = page.getByTestId('report-body');
    await expect(body.getByRole('heading', { level: 2, name: 'Availability' })).toBeVisible();
    await expect(body).toContainText('probes');
    await expect(body.locator('table')).toHaveCount(1);
    await expect(body.getByRole('columnheader', { name: 'page' })).toBeVisible();

    // The draft's own h1 and byline are not repeated under the page header.
    await expect(body.locator('h1')).toHaveCount(0);
    await expect(body).not.toContainText('Drafted by the system');

    const notes = page.getByTestId('report-notes');
    await expect(notes).toContainText('No decisions written yet');
    await expect(notes).toContainText(`content/reports/${MONTH}.md`);
  });

  test('the Decisions section appears once: the page renders it, the draft does not', async ({ page }) => {
    await page.goto(`/reports/${MONTH}/`);
    await expect(page.getByRole('heading', { level: 2, name: 'Decisions' })).toHaveCount(1);
    await expect(page.getByTestId('report-body')).not.toContainText('The system knows what happened');
  });

  test('the foot links to the status page, the runbook and the reports branch', async ({ page }) => {
    await page.goto(`/reports/${MONTH}/`);
    // next/link adds the trailing slash the site is exported with.
    await expect(page.getByRole('link', { name: 'the status page' })).toHaveAttribute('href', '/status/');
    await expect(page.getByRole('link', { name: 'the runbook' })).toHaveAttribute('href', '/runbook/');
    await expect(page.getByRole('link', { name: 'the reports branch' })).toHaveAttribute(
      'href',
      'https://github.com/sbmagar13/sbmagar13.github.io/tree/reports',
    );
  });

  test('mobile: the review has no horizontal scroll and the table scrolls on its own', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the mobile project only');
    await page.goto(`/reports/${MONTH}/`);
    await expect(page.getByTestId('report-notes')).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
    const wrap = page.getByTestId('report-body').locator('table').locator('..');
    await expect(wrap).toHaveAttribute('tabindex', '0');
  });
});

// The pure helpers, in Node, no browser.
test.describe('reports lib', () => {
  const DRAFT = [
    '# December 2026: the monthly review',
    '',
    '_Drafted by the system on 10:51 UTC, 1 Jan from the probe log._',
    '',
    '## Availability',
    '',
    '**100%** over 8 probes.',
    '',
    '## Decisions',
    '',
    '_For a human._',
    '',
    '- Was the SLO the right one?',
    '',
  ].join('\n');

  test('monthLabel turns YYYY-MM into the month and year', () => {
    expect(monthLabel('2026-12')).toBe('December 2026');
    expect(monthLabel('2027-01')).toBe('January 2027');
    expect(monthLabel('2026-06')).toBe('June 2026');
  });

  test('monthLabel leaves anything that is not YYYY-MM alone', () => {
    expect(monthLabel('latest')).toBe('latest');
    expect(monthLabel('2026-13')).toBe('2026-13');
    expect(monthLabel('')).toBe('');
  });

  test('formatDrafted prints the day, month, year and the UTC time', () => {
    expect(formatDrafted('2027-01-01T10:53:12.454Z')).toBe('1 Jan 2027, 10:53 UTC');
    expect(formatDrafted('2026-12-31T23:05:00Z')).toBe('31 Dec 2026, 23:05 UTC');
    expect(formatDrafted('not a date')).toBe('not a date');
  });

  test('stripTitle drops the h1 and the byline under it', () => {
    const out = stripTitle(DRAFT);
    expect(out.startsWith('## Availability')).toBe(true);
    expect(out).not.toContain('# December 2026');
    expect(out).not.toContain('Drafted by the system');
    expect(out).toContain('**100%** over 8 probes.');
  });

  test('stripTitle keeps a paragraph that is not a byline', () => {
    const out = stripTitle('# Title\n\nA plain first paragraph.\n\n## Next\n');
    expect(out).toBe('A plain first paragraph.\n\n## Next\n');
  });

  test('stripTitle leaves a draft without an h1 unchanged', () => {
    const body = '## Availability\n\nAll up.\n';
    expect(stripTitle(body)).toBe(body);
    expect(stripTitle(stripTitle(DRAFT))).toBe(stripTitle(DRAFT));
  });

  test('stripDecisions removes the Decisions section to the end', () => {
    const out = stripDecisions(DRAFT);
    expect(out).not.toContain('## Decisions');
    expect(out).not.toContain('Was the SLO the right one');
    expect(out).toContain('## Availability');
    expect(out.endsWith('**100%** over 8 probes.\n')).toBe(true);
  });

  test('stripDecisions stops at the next h2 when Decisions is not last', () => {
    const md = '## Decisions\n\n- a\n\n## Journeys\n\nNo walks.\n';
    expect(stripDecisions(md)).toBe('## Journeys\n\nNo walks.\n');
  });

  test('stripDecisions leaves a draft without the section unchanged', () => {
    const body = '## Availability\n\nAll up.\n';
    expect(stripDecisions(body)).toBe(body);
  });

  test('the two strippers compose into a body with neither the header nor the decisions', () => {
    const out = stripDecisions(stripTitle(DRAFT));
    expect(out).toBe('## Availability\n\n**100%** over 8 probes.\n');
  });
});
