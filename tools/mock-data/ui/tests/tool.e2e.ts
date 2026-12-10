import { type Page, expect, test } from '@playwright/test';

const toolPath = '/tools/mock-data';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-started')) {
      sessionStorage.setItem('e2e-started', '1');
      localStorage.clear();
    }
    localStorage.setItem('goblin.locale', 'en');
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(toolPath);
  await expect(page.getByRole('heading', { name: 'Mock Data', level: 1 })).toBeVisible();
});

function preview(page: Page) {
  return page.locator('.mock-data-viewer .cm-content');
}

async function seedField(page: Page) {
  const field = page.getByLabel('Seed', { exact: true });
  if (!(await field.isVisible())) await page.getByRole('button', { name: /^Options/ }).click();
  return field;
}

async function generate(page: Page, seed: string) {
  await (await seedField(page)).fill(seed);
  const button = page.getByRole('button', { name: 'Generate' });
  await button.click();
  await expect(page.getByText('The schema changed.', { exact: false })).toBeHidden();
  await expect(button).not.toHaveAttribute('aria-busy', 'true');
}

test('generate the sample in every format, copy and download', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await expect(page.getByRole('textbox', { name: 'Table name' })).toHaveCount(3);
  await expect(preview(page)).toContainText('"users"');
  await expect(page.getByText(/^Seed \d+$/)).toHaveCount(0);
  const headerHeights = await page
    .locator('.mock-data-pane-header')
    .evaluateAll((headers) => headers.map((header) => header.getBoundingClientRect().height));
  expect(new Set(headerHeights).size).toBe(1);
  const loaded = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((entry) => entry.name),
  );
  expect(loaded.filter((name) => name.includes('faker'))).toEqual([]);

  await generate(page, '42');
  await expect(preview(page)).toContainText('"users"');
  await expect(preview(page)).toHaveAttribute('contenteditable', 'false');
  const shown = await preview(page).innerText();
  await preview(page).click();
  await page.keyboard.type('typed');
  expect(await preview(page).innerText()).toBe(shown);
  await expect(page.getByText(/rows · /)).toBeVisible();

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.startsWith('{"users":[{')).toBe(true);
  expect(copied).not.toContain('\n');

  const [json] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(json.suggestedFilename()).toBe('mock-data.json');

  await page.getByRole('tab', { name: 'XML' }).click();
  await expect(preview(page)).toContainText('<users>');
  await page.getByText('Attributes', { exact: true }).click();
  await expect(preview(page)).toContainText('<row id="1"');

  await page.getByRole('tab', { name: 'XML' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'CSV' })).toBeFocused();
  await expect(preview(page)).toContainText('id,full_name');
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe('mock-data.csv.zip');

  await page.getByRole('tab', { name: 'SQL' }).click();
  await expect(preview(page)).toContainText('INSERT INTO `users`');
  await page.getByText('PostgreSQL', { exact: true }).click();
  await expect(preview(page)).toContainText('OVERRIDING SYSTEM VALUE');
  await page.getByText('MSSQL', { exact: true }).click();
  await expect(preview(page)).toContainText('SET IDENTITY_INSERT [users] ON;');
});

test('the same seed gives the same data, and edits mark the output stale', async ({ page }) => {
  await generate(page, '7');
  const first = await preview(page).innerText();
  await generate(page, '7');
  expect(await preview(page).innerText()).toBe(first);

  await page.getByRole('textbox', { name: 'Table name' }).first().fill('people');
  await expect(page.getByText('The schema changed.', { exact: false })).toBeVisible();
});

test('schema problems block Generate and show next to the field', async ({ page }) => {
  const options = page.getByRole('button', { name: 'Column options' }).first();
  await expect(options).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByLabel('Start at')).toBeHidden();
  await options.click();
  await expect(page.getByLabel('Start at')).toBeVisible();
  await page.getByLabel('Start at').fill('');
  await options.click();
  await expect(page.getByLabel('Start at')).toBeHidden();
  await expect(options).toHaveAttribute('aria-expanded', 'false');
  await options.click();
  await page.getByLabel('Start at').fill('1');
  await expect(page.getByLabel('Start at')).toBeVisible();
  await options.click();
  await expect(page.getByLabel('Start at')).toBeHidden();

  const name = page.getByRole('textbox', { name: 'Table name' }).first();
  await name.fill('my users');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Use letters, digits and _', { exact: false }).first()).toBeVisible();
  await expect(page.getByText(/Problems in the schema: \d/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate' })).toBeDisabled();

  await name.fill('users');
  await expect(page.getByRole('button', { name: 'Generate' })).toBeEnabled();

  const seed = await seedField(page);
  await seed.fill('-1');
  await expect(seed).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('A whole number from 0 to 2,147,483,647.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generate' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Options/ })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Options/ })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await (await seedField(page)).fill('');
  await expect(page.getByRole('button', { name: 'Generate' })).toBeEnabled();
});

test('an edited schema opens without the sample data', async ({ page }) => {
  await expect(preview(page)).toContainText('"users"');
  await page.getByRole('textbox', { name: 'Table name' }).first().fill('customers');
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Table name' }).first()).toHaveValue('customers');
  await expect(page.getByText('No data yet')).toBeVisible();
  await page.getByRole('tab', { name: 'SQL' }).click();
  await expect(page.getByText('Database', { exact: true })).toBeHidden();
});

test('autosave, export, clear and import the schema', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Table name' }).first().fill('customers');
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Table name' }).first()).toHaveValue('customers');

  const [exported] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export' }).click(),
  ]);
  expect(exported.suggestedFilename()).toBe('mock-data-schema.json');
  const file = await exported.path();

  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByRole('button', { name: 'Yes, clear' }).click();
  await expect(page.getByRole('textbox', { name: 'Table name' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeFocused();

  await page.getByLabel('Import').setInputFiles(file);
  await expect(page.getByRole('textbox', { name: 'Table name' })).toHaveCount(3);
  await expect(page.getByRole('textbox', { name: 'Table name' }).first()).toHaveValue('customers');

  await page.getByLabel('Import').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"nope":true}'),
  });
  await expect(page.getByText('That file cannot be imported.')).toBeVisible();
});

test('the mobile layout switches between schema and output', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('region', { name: 'Output' })).toBeHidden();
  await generate(page, '3');
  await expect(page.getByRole('region', { name: 'Output' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Schema' })).toBeHidden();
  await page.getByRole('button', { name: 'Schema', pressed: false }).click();
  await expect(page.getByRole('region', { name: 'Schema' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
