import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { formatDocument, parseSpec } from '@goblin/tool-openapi-slicer-shared/document';
import { utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';

const petstore = readFileSync(
  new URL('../../shared/tests/fixtures/petstoreSmall.yaml', import.meta.url),
  'utf8',
);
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

const textBox = (page: Page) => page.getByRole('textbox', { name: 'File content' });
const checkbox = (page: Page, name: string) => page.getByRole('checkbox', { name });
const viewer = (page: Page) => page.locator('.openapi-slicer-viewer .cm-content');
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const sizes = (before: string, after: string) => {
  const bytes = (text: string) => new Intl.NumberFormat('en').format(utf8Length(text));
  return `Before: ${bytes(before)} bytes · After: ${bytes(after)} bytes`;
};

const tab = (page: Page, name: 'Editor' | 'Select operations') => page.getByRole('tab', { name });

async function enter(page: Page, text: string) {
  await tab(page, 'Editor').click();
  await textBox(page).fill(text);
}

async function enterAndList(page: Page, text: string) {
  await enter(page, text);
  await tab(page, 'Select operations').click();
}

async function copy(page: Page) {
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  return clipboard(page);
}

test('opens with a sample that can be sliced at once', async ({ page }) => {
  await expect(textBox(page)).toContainText('title: Shop API');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Select operations' }).click();
  await expect(tab(page, 'Select operations')).toBeFocused();
  await expect(page.getByText('5 operations, 0 selected')).toBeVisible();
  await checkbox(page, 'getOrder').check();
  await expect(viewer(page)).toContainText('operationId: getOrder');
  await expect(tab(page, 'Select operations')).toHaveText('Select operations (1)');
});

test('paste, select getPet, see sizes and copy, without any API request', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await enterAndList(page, petstore);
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
  await enterAndList(page, petstore);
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
  await enterAndList(page, petstore);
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
  await expect(textBox(page)).toHaveText(/^Paste, drop or open/);
  await expect(textBox(page)).toBeFocused();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByLabel('Open file').setInputFiles({
    name: 'petstore.yaml',
    mimeType: 'application/yaml',
    buffer: Buffer.from(petstore.replaceAll('\n', '\r\n')),
  });
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await checkbox(page, 'getPet').check();
  await expect(page.getByText(sizes(petstore, yamlSlice))).toBeVisible();

  await enter(page, 'hello');
  await expect(page.getByText('Invalid OpenAPI document. Required fields')).toBeVisible();
  await expect(tab(page, 'Select operations')).toBeDisabled();
  await expect(textBox(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(textBox(page)).toHaveAccessibleDescription(/Invalid OpenAPI document/);
  await expect(page.getByRole('checkbox')).toHaveCount(0);

  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('No slice yet')).toBeVisible();
  await expect(textBox(page)).not.toHaveAttribute('aria-invalid', 'true');
});

test('a text over the limit shows its own error', async ({ page }) => {
  await textBox(page).fill('a'.repeat(4_000_001));
  await expect(
    page.getByText('Document too large. Maximum length: 4,000,000 characters.'),
  ).toBeVisible();
});

test('an error names what is wrong and where', async ({ page }) => {
  const detail = page.locator('#openapi-slicer-text-error');
  for (const [text, message, title] of [
    ['openapi: 3.0.3\ninfo: *a', 'Check your JSON or YAML syntax.', 'Syntax error on line 2.'],
    ['swagger: "2.0"', 'Convert it to OpenAPI 3.0 or 3.1.', 'Swagger 2.0 is not supported.'],
    ['openapi: 3.0.3\ninfo: {}', 'It must be an object.', 'Invalid or missing paths.'],
  ]) {
    await textBox(page).fill(text);
    await expect(detail).toHaveText(`${title} ${message}`);
    await expect(detail.locator('strong, button')).toHaveText(title);
  }
});

test('a syntax error leads to its line', async ({ page }) => {
  await textBox(page).fill(`openapi: 3.0.3\n${'# note\n'.repeat(98)}info: *a\n`);
  await page.getByRole('button', { name: 'Syntax error on line 100.' }).click();
  await expect(textBox(page)).toBeFocused();
  await expect(page.locator('.openapi-slicer-editor .cm-activeLine')).toHaveText('info: *a');
  await expect(page.locator('.openapi-slicer-editor .cm-activeLineGutter').first()).toHaveText(
    '100',
  );
});

test('works with the keyboard only', async ({ page }) => {
  await textBox(page).fill(petstore);
  await textBox(page).press('Shift+Tab');
  await expect(tab(page, 'Editor')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Select operations')).toBeFocused();
  await expect(page.getByRole('checkbox')).toHaveCount(3);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('searchbox', { name: 'Find an operation' })).toBeFocused();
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
  await enterAndList(page, petstore);
  await checkbox(page, 'getPet').check();
  const filter = page.getByRole('searchbox', { name: 'Find an operation' });
  await filter.fill('nothing');
  await expect(page.getByText('No operation matches your search.')).toBeVisible();
  await expect(page.getByText('Showing 0 of 3 operations, 1 selected')).toBeVisible();
  await filter.fill('');
  await expect(checkbox(page, 'getPet')).toBeChecked();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByText('3 operations, 0 selected')).toBeVisible();
  await expect(filter).toBeFocused();
  await expect(page.getByText('No slice yet')).toBeVisible();
});

test('selecting an operation does not move the list', async ({ page }) => {
  const list = page.locator('.openapi-slicer-operations');
  const clear = page.getByRole('button', { name: 'Clear selection' });
  await tab(page, 'Select operations').click();
  await expect(clear).toBeDisabled();
  await checkbox(page, 'getOrder').scrollIntoViewIfNeeded();
  const before = await list.boundingBox();
  await checkbox(page, 'getOrder').check();
  await expect(clear).toBeEnabled();
  expect(await list.boundingBox()).toEqual(before);
});

test('only an opened file leads to the operations, not an edit', async ({ page }) => {
  const open = (text: string) =>
    page.getByLabel('Open file').setInputFiles({
      name: 'petstore.yaml',
      mimeType: 'application/yaml',
      buffer: Buffer.from(text),
    });
  await open(petstore);
  await expect(tab(page, 'Select operations')).toHaveAttribute('aria-selected', 'true');
  await open('hello');
  await expect(tab(page, 'Editor')).toHaveAttribute('aria-selected', 'true');
  await textBox(page).fill(petstore);
  await expect(tab(page, 'Select operations')).toHaveText('Select operations');
  await expect(textBox(page)).toBeFocused();
});

test('an empty text box says what to put in it', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(textBox(page)).toHaveText(/^Paste, drop or open/);
});

test('50 operations are the most one slice can have', async ({ page }) => {
  const paths = Object.fromEntries(
    Array.from({ length: 51 }, (_, index) => [`/item${index}`, { get: { responses: {} } }]),
  );
  await enterAndList(
    page,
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
  await enterAndList(page, petstore);
  await checkbox(page, 'getPet').check();
  await checkbox(page, 'createOrder').check();

  await enter(page, 'openapi: [');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await enterAndList(page, petstore.replace('Get one pet', 'Get a pet'));
  await expect(checkbox(page, 'getPet')).toBeChecked();

  await enterAndList(page, petstore.replace('/orders:', '/purchases:'));
  await expect(page.getByText('3 operations, 1 selected')).toBeVisible();
  await expect(checkbox(page, 'createOrder')).not.toBeChecked();
});

test('mobile width has no horizontal scroll and both panes work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterAndList(page, petstore);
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

  await expect(page.getByRole('alert')).toContainText('Maximum length: 4,000,000 characters.');
  await expect(textBox(page)).toContainText('title: Shop API');
});
