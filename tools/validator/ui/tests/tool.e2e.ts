import { type Page, expect, test } from '@playwright/test';

const schema =
  '{"type":"object","required":["name"],"properties":{"name":{"type":"string"},"age":{"type":"integer"}}}';
const invalid = '{\n  "age": "secret-value",\n  "other": true\n}';

let sentRequests: string[];

test.beforeEach(async ({ page }) => {
  sentRequests = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.url().includes('/api/')) {
      sentRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await page.addInitScript(() => localStorage.setItem('goblin.locale', 'en'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tools/validator');
  await expect(page.getByRole('textbox', { name: 'Document editor' })).toBeVisible();
});

test.afterEach(() => {
  expect(sentRequests).toEqual([]);
});

const documentEditor = (page: Page) => page.getByRole('textbox', { name: 'Document editor' });
const schemaEditor = (page: Page) => page.getByRole('textbox', { name: 'Schema editor' });
const check = (page: Page) => page.getByRole('button', { name: 'Check', exact: true }).click();
const errors = (page: Page) => page.locator('.validator-error');
const activeLine = (page: Page) =>
  page.locator('.validator-pane').first().locator('.cm-activeLine');

test('opens with an example for each kind, and keeps an edited document', async ({ page }) => {
  await expect(schemaEditor(page)).toContainText('"required"');
  await check(page);
  await expect(errors(page)).toHaveCount(3);

  await page.getByText('OpenAPI', { exact: true }).click();
  await expect(documentEditor(page)).toContainText('openapi: 3.0.3');
  await check(page);
  await expect(errors(page)).toHaveCount(2);

  await page.getByText('JSON Schema', { exact: true }).click();
  await expect(documentEditor(page)).toContainText('"role": "boss"');
  await documentEditor(page).fill('{"mine": 1}');
  await page.getByText('OpenAPI', { exact: true }).click();
  await expect(documentEditor(page)).toHaveText('{"mine": 1}');
});

test('select an error to move the editor there, without a request', async ({ page }) => {
  await schemaEditor(page).fill(schema);
  await documentEditor(page).fill(invalid);
  await check(page);
  await expect(page.getByText('Errors: 2')).toBeVisible();
  await expect(errors(page)).toHaveCount(2);
  await errors(page).filter({ hasText: '/age' }).press('Enter');
  await expect(activeLine(page)).toContainText('"age"');
  await expect(documentEditor(page)).toBeFocused();
});

test('edits clear the result, and the other outcomes show', async ({ page }) => {
  await schemaEditor(page).fill(schema);
  await documentEditor(page).fill(invalid);
  await check(page);
  await expect(errors(page)).toHaveCount(2);
  await documentEditor(page).fill('{"name": "a"}');
  await expect(errors(page)).toHaveCount(0);
  await check(page);
  await expect(page.getByText('The document is valid')).toBeVisible();

  await schemaEditor(page).fill('{"type": "nothing"}');
  await expect(page.getByText('The document is valid')).toBeHidden();
  await check(page);
  await expect(page.getByText('The schema cannot be used')).toBeVisible();
  await expect(page.locator('.validator-schema-message')).toContainText('/type');

  await schemaEditor(page).fill(schema);
  await documentEditor(page).fill(invalid);
  await check(page);
  await expect(errors(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'VI', exact: true }).click();
  await expect(errors(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText('Phải có thuộc tính "name".')).toBeVisible();
});

test('a long list is cut', async ({ page }) => {
  await schemaEditor(page).fill('{"items": {"type": "string"}}');
  await documentEditor(page).fill(JSON.stringify(Array.from({ length: 60 }, () => 1)));
  await check(page);
  await expect(page.getByText('Showing the first 50 of 60')).toBeVisible();
  await expect(errors(page)).toHaveCount(50);
});

test('OpenAPI: a YAML parse error, and the document stays between kinds', async ({ page }) => {
  await documentEditor(page).fill('openapi: 3.1.0\ninfo: [\n\n\nx');
  await page.getByText('OpenAPI', { exact: true }).click();
  await expect(schemaEditor(page)).toBeHidden();
  await expect(documentEditor(page)).toContainText('openapi: 3.1.0');
  await check(page);
  await expect(errors(page)).toHaveCount(1);
  const line = /line (\d+)/.exec(await errors(page).innerText())?.[1];
  await errors(page).click();
  await expect(documentEditor(page)).toBeFocused();
  await expect(page.locator('.validator-pane .cm-lineNumbers .cm-activeLineGutter')).toHaveText(
    line ?? 'no line in the message',
  );
});

test('a dropped file replaces the document', async ({ page }) => {
  await documentEditor(page).fill('old text');
  const data = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['{"dropped": 1}'], 'a.json', { type: 'application/json' }));
    return transfer;
  });
  await documentEditor(page).dispatchEvent('drop', { dataTransfer: data });
  await expect(documentEditor(page)).toHaveText('{"dropped": 1}');
  await page.waitForTimeout(300);
  await expect(documentEditor(page)).toHaveText('{"dropped": 1}');
});

test('the mobile layout has no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await schemaEditor(page).fill(schema);
  await documentEditor(page).fill(`{"age": "${'x'.repeat(200)}"}`);
  await check(page);
  await expect(errors(page)).toHaveCount(2);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
