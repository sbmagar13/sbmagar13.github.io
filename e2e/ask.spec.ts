import { test, expect } from '@playwright/test';

// /ask: the deterministic answerer as a page. Every answer comes from
// src/lib/ask.ts over the career record, no network and no model, so the
// tests can expect exact sources and the same words every run.

test.describe('ask', () => {
  test('/ask/ answers a sample question with a source link and puts it in the URL', async ({ page }) => {
    await page.goto('/ask/');
    await expect(page.getByRole('heading', { level: 1, name: /Ask me anything/ })).toBeVisible();
    await page.getByRole('button', { name: 'Do you have production Kubernetes experience?' }).click();
    const answer = page.getByTestId('ask-answer');
    await expect(answer).toBeVisible();
    await expect(answer).toContainText('K3s');
    await expect(answer.getByRole('link', { name: '/work' })).toHaveAttribute('href', /\/work/);
    await expect(page).toHaveURL(/\/ask\/\?q=Do%20you%20have/);
  });

  test('/ask/?q= answers on load and fills the box', async ({ page }) => {
    const question = 'What was your hardest incident?';
    await page.goto(`/ask/?q=${encodeURIComponent(question)}`);
    const answer = page.getByTestId('ask-answer');
    await expect(answer).toContainText('19-minute');
    await expect(page.getByRole('textbox', { name: 'Your question' })).toHaveValue(question);
    await expect(answer.getByRole('link', { name: '/writing/redis-keys-outage' })).toBeVisible();
  });

  test('/ask/ says when the record has nothing and offers email with the question in the subject', async ({ page }) => {
    await page.goto('/ask/');
    const box = page.getByRole('textbox', { name: 'Your question' });
    await box.fill('What is your favourite colour?');
    await box.press('Enter');
    const answer = page.getByTestId('ask-answer');
    await expect(answer).toContainText('I do not have that on file');
    const mail = answer.getByRole('link', { name: /Email this question/ });
    await expect(mail).toHaveAttribute('href', /^mailto:sagar@sagarbudhathoki\.com\?subject=What%20is%20your%20favourite%20colour/);
  });

  test('the palette answers a question ending in ? and Enter opens it on /ask/', async ({ page }) => {
    await page.goto('/learn/');
    await page.getByRole('button', { name: 'Search this site' }).click();
    const box = page.getByRole('combobox');
    await expect(box).toBeVisible();
    await box.fill('Do you have production Kubernetes experience?');
    const row = page.getByRole('option').filter({ hasText: 'Open the full answer on /ask' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('K3s');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/ask\/\?q=/);
    await expect(page.getByTestId('ask-answer')).toContainText('K3s');
  });
});
