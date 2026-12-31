import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { formatDocument, parseSpec } from '@goblin/tool-openapi-slicer-shared/document';
import { utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';

const petstore = readFileSync(
  new URL('../../shared/tests/fixtures/petstoreSmall.yaml', import.meta.url),
  'utf8',
);
const sample = readFileSync(new URL('../src/sampleData/shopApi.yaml', import.meta.url), 'utf8');
const getPet = sliceDocument(parseSpec(petstore).document, [{ method: 'get', path: '/pets/{id}' }]);
const yamlSlice = formatDocument(getPet, 'yaml');
const jsonSlice = formatDocument(getPet, 'json');

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => localStorage.setItem('goblin.locale', 'en'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tools/openapi-slicer');
  await expect(page.getByRole('heading', { name: 'OpenAPI Slicer', level: 1 })).toBeVisible();
});

const textBox = (page: Page) => page.getByRole('textbox', { name: 'OpenAPI text' });
const checkbox = (page: Page, name: string) => page.getByRole('checkbox', { name });
const viewer = (page: Page) => page.locator('.openapi-slicer-viewer .cm-content');
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const sizes = (before: string, after: string) => {
  const bytes = (text: string) => new Intl.NumberFormat('en').format(utf8Length(text));
  return `Before: ${bytes(before)} bytes · After: ${bytes(after)} bytes`;
};

async function copy(page: Page) {
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  return clipboard(page);
}

test('opens with a sample that can be sliced at once', async ({ page }) => {
  await expect(textBox(page)).toHaveValue(sample);
  await expect(page.getByText('5 operations, 0 selected')).toBeVisible();
  await checkbox(page, 'getOrder').check();
  await expect(viewer(page)).toContainText('operationId: getOrder');
});

test('paste, select getPet, see sizes and copy, without any API request', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await textBox(page).fill(petstore);
  await expect(page.getByText('3 operations, 0 selected')).toBeVisible();
  await checkbox(page, 'getPet').check();
  await expect(page.getByText('3 operations, 1 selected')).toBeVisible();
  await expect(page.getByText(sizes(petstore, yamlSlice))).toBeVisible();
  await expect(viewer(page)).toContainText('operationId: getPet');

  expect(await copy(page)).toBe(yamlSlice);
  expect(Object.keys(getPet.paths ?? {})).toEqual(['/pets/{id}']);
  expect(getPet.components).toEqual({
    schemas: { Pet: expect.anything(), Category: expect.anything(), Error: expect.anything() },
  });
  expect(requests.filter((url) => url.includes('/api/'))).toEqual([]);
});

test('download as YAML, then switch to JSON', async ({ page }) => {
  await textBox(page).fill(petstore);
  await checkbox(page, 'getPet').check();
  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download' }).click(),
    ]);
    return [file.suggestedFilename(), readFileSync(await file.path(), 'utf8')];
  };
  expect(await download()).toEqual(['openapi-slice.yaml', yamlSlice]);

  await page.getByText('JSON', { exact: true }).click();
  await expect(viewer(page)).toContainText('"operationId": "getPet"');
  await expect(page.getByText(sizes(petstore, jsonSlice))).toBeVisible();
  expect(await download()).toEqual(['openapi-slice.json', jsonSlice]);

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await textBox(page).fill(petstore);
  await checkbox(page, 'getPet').check();
  await expect(page.getByRole('radio', { name: 'YAML' })).toBeChecked();
});

test('drop a file, open a file, type a wrong text and clear', async ({ page }) => {
  const data = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'petstore.yaml'));
    return transfer;
  }, petstore);
  const pane = page.getByRole('region', { name: 'OpenAPI file', exact: true });
  await pane.dispatchEvent('dragenter', { dataTransfer: data });
  await expect(page.getByText('Drop the file here')).toBeVisible();
  await pane.dispatchEvent('drop', { dataTransfer: data });
  await expect(page.getByRole('checkbox')).toHaveCount(3);

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(textBox(page)).toHaveValue('');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByLabel('Open file').setInputFiles({
    name: 'petstore.yaml',
    mimeType: 'application/yaml',
    buffer: Buffer.from(petstore.replaceAll('\n', '\r\n')),
  });
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await expect(textBox(page)).toHaveValue(petstore);

  await textBox(page).fill('hello');
  await expect(page.getByText('This is not an OpenAPI 3.0 or 3.1 document')).toBeVisible();
  await expect(textBox(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(textBox(page)).toHaveAccessibleDescription(/not an OpenAPI/);
  await expect(page.getByRole('checkbox')).toHaveCount(0);

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('No slice yet')).toBeVisible();
  await expect(textBox(page)).not.toHaveAttribute('aria-invalid', 'true');
});

test('a text over the limit shows its own error', async ({ page }) => {
  await textBox(page).fill('a'.repeat(4_000_001));
  await expect(page.getByText('The text is longer than 4,000,000 characters.')).toBeVisible();
});

test('works with the keyboard only', async ({ page }) => {
  await textBox(page).fill(petstore);
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await textBox(page).press('Tab');
  await expect(page.getByRole('searchbox', { name: 'Filter operations' })).toBeFocused();
  await page.keyboard.type('getPet');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(checkbox(page, 'getPet')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(checkbox(page, 'getPet')).toBeChecked();
  const copyButton = page.getByRole('button', { name: 'Copy' });
  for (let step = 0; step < 15; step += 1) {
    if (await copyButton.evaluate((button) => button === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(copyButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await clipboard(page)).toBe(yamlSlice);
});

test('the filter keeps hidden selections and says when nothing matches', async ({ page }) => {
  await textBox(page).fill(petstore);
  await checkbox(page, 'getPet').check();
  const filter = page.getByRole('searchbox', { name: 'Filter operations' });
  await filter.fill('nothing');
  await expect(page.getByText('No operation matches the filter.')).toBeVisible();
  await expect(page.getByText('3 operations, 1 selected')).toBeVisible();
  await filter.fill('');
  await expect(checkbox(page, 'getPet')).toBeChecked();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByText('3 operations, 0 selected')).toBeVisible();
  await expect(filter).toBeFocused();
  await expect(page.getByText('No slice yet')).toBeVisible();
});

test('50 operations are the most one slice can have', async ({ page }) => {
  const paths = Object.fromEntries(
    Array.from({ length: 51 }, (_, index) => [`/item${index}`, { get: { responses: {} } }]),
  );
  await textBox(page).fill(
    JSON.stringify({ openapi: '3.1.0', info: { title: 'Many', version: '1' }, paths }),
  );
  await expect(page.getByRole('checkbox')).toHaveCount(51);
  const reason = page.getByText('A slice can have 50 operations at most.', { exact: false });
  await expect(reason).toHaveCount(0);
  for (let index = 0; index < 50; index += 1) await page.getByRole('checkbox').nth(index).check();
  await expect(page.getByRole('checkbox').nth(50)).toBeDisabled();
  await expect(reason).toBeVisible();
  await page.getByRole('checkbox').nth(0).uncheck();
  await expect(page.getByRole('checkbox').nth(50)).toBeEnabled();
});

test('a selection survives an edit, and goes away with its operation', async ({ page }) => {
  await textBox(page).fill(petstore);
  await checkbox(page, 'getPet').check();
  await checkbox(page, 'createOrder').check();

  await textBox(page).fill('openapi: [');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await textBox(page).fill(petstore.replace('Get one pet', 'Get a pet'));
  await expect(checkbox(page, 'getPet')).toBeChecked();

  await textBox(page).fill(petstore.replace('/orders:', '/purchases:'));
  await expect(page.getByText('3 operations, 1 selected')).toBeVisible();
  await expect(checkbox(page, 'createOrder')).not.toBeChecked();
});

test('mobile width has no horizontal scroll and both panes work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await textBox(page).fill(petstore);
  await checkbox(page, 'getPet').check();
  await expect(page.getByRole('region', { name: 'Slice', exact: true })).toBeVisible();
  expect(await copy(page)).toBe(yamlSlice);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('a file that is far too large is not opened and the message names the limit', async ({
  page,
}) => {
  await page.getByLabel('Open file').setInputFiles({
    name: 'large.yaml',
    mimeType: 'application/yaml',
    buffer: Buffer.alloc(12_000_001, '#'),
  });

  await expect(page.getByRole('alert')).toContainText('longer than 4,000,000 characters');
  await expect(textBox(page)).toHaveValue(sample);
});
