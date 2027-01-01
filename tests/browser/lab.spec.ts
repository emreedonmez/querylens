import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import raw from '../../docs/case-study/report.json' with { type: 'json' };

test('the built-in mix survives sharing without exposing manual cases', async ({ page }) => {
  await page.goto('/?view=lab&lang=tr');
  await page.getByRole('button', { name: '%20', exact: true }).click();
  await expect(page).toHaveURL(/mix=20/);
  await page.reload();
  await expect(page.locator('.payback')).toContainText('68 okuma');
  await page.getByRole('combobox', { name: 'Language / Dil' }).selectOption('en');
  await expect(page.locator('.payback')).toContainText('68 reads');
  await page.getByRole('button', { name: 'Edit cases' }).click();
  await page.getByRole('spinbutton').first().fill('12345');
  await expect(page).not.toHaveURL(/mix=|12345/);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('slider')).toHaveValue('80');
  for (const mix of ['0', '100', '101', '2.5', '-3', '20&mix=50']) {
    await page.goto('/?view=lab&mix=' + mix);
    await expect(page.getByRole('slider')).toHaveValue(['0', '100'].includes(mix) ? mix : '80');
  }
  await page.getByRole('button', { name: '50%', exact: true }).click();
  await expect(page).toHaveURL(/mix=50/);
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page).not.toHaveURL(/mix=/);
});

test('Turkish simulation keeps its state when switching languages and replays the edited mix', async ({
  page,
}) => {
  const resources: string[] = [];
  page.on('request', (r) => resources.push(r.url()));
  await page.goto('/?view=lab&lang=tr');
  await expect(page.locator('.payback')).toContainText('18 okuma');
  await page.getByRole('button', { name: '%20', exact: true }).click();
  await expect(page.locator('.payback')).toContainText('68 okuma');
  await page.getByRole('combobox', { name: 'Language / Dil' }).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.payback')).toContainText('68 reads');
  await page.getByRole('button', { name: 'Load this mix' }).click();
  await page.getByRole('button', { name: 'Save scenario', exact: true }).click();
  const code = await page.locator('.scenario-preview pre').innerText();
  const cases = JSON.parse(code).settings.workload.flatMap((q: any) => q.cases);
  expect(cases.map((c: any) => c.frequency)).toEqual([60, 20, 320]);
  await page.getByRole('button', { name: 'Close preview' }).click();
  await page.getByRole('button', { name: /Run comparison/ }).click();
  await expect(page.locator('.weighted-summary')).toContainText('400 declared executions', {
    timeout: 35000,
  });
  await page.locator('.advice summary').click();
  await expect(page.locator('.advice li').first()).toBeVisible();
  expect(resources.some((url) => url.includes('pglite') || url.includes('pg.worker'))).toBe(false);
});
test('report files are compared locally and wrong reports are rejected', async ({ page }) => {
  await page.goto('/?view=compare');
  const upload = (slot: string, data: unknown) =>
    page.getByLabel('JSON ' + slot).setInputFiles({
      name: 'experiment.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await upload('A', raw);
  await upload('B', raw);
  await expect(page.locator('.report-diff tbody tr')).toHaveCount(3);
  await upload('B', { ...raw, equivalent: false });
  await expect(page.getByRole('alert')).toContainText('matching results');
  await upload('B', {});
  await expect(page.getByRole('alert')).toContainText('valid QueryLens');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(raw.id);
});
test('PostgreSQL plans load only on request and return equal rows', async ({ page }) => {
  test.setTimeout(125000);
  await page.goto('/?view=postgres');
  await page
    .getByLabel('PostgreSQL EXPLAIN JSON')
    .fill('[{"Plan":{"Node Type":"Seq Scan","Plan Rows":12}}]');
  await page.getByRole('button', { name: 'Inspect plan' }).click();
  await expect(page.locator('.pg')).toContainText('Seq Scan · ≈ 12');
  await page.getByRole('button', { name: 'Run PostgreSQL' }).click();
  const result = page.getByTestId('pg-result');
  await expect(result).toContainText('10 matching rows', { timeout: 97000 });
  await expect(result).toContainText('by_customer');
});
test('new pages fit mobile screens and expose accessible controls', async ({ page }) => {
  for (const view of ['lab', 'compare', 'postgres']) {
    await page.goto('/?view=' + view + '&lang=tr');
    await page.setViewportSize({ width: 320, height: 820 });
    await expect(page.locator('main h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const violations = (
      await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    ).violations;
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  }
});
