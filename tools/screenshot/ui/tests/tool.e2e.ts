/*
 * The API refuses local fixture pages and tests use no network, so both endpoints are mocked: the
 * tests check the body the page sends and what it does with the answer. The last test uses the real
 * API, with requests that need no network.
 */
import { type Page, expect, test } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAADklEQVR4nGP4z8AARAwACv4B/+4UWyUAAAAASUVORK5CYII=',
  'base64',
);
const devices = [
  { name: 'desktop', width: 1280, height: 800, scale: 1 },
  { name: 'iPhone 15', width: 393, height: 659, scale: 3 },
];

let sent: unknown[] = [];

async function mockCapture(page: Page, status = 200, ready = 'true', code = '') {
  await page.route('**/api/tools/screenshot', (route) => {
    sent.push(route.request().postDataJSON());
    return status === 200
      ? route.fulfill({ body: png, contentType: 'image/png', headers: { 'x-page-ready': ready } })
      : route.fulfill({ status, json: { code, message: 'mock' } });
  });
}

async function open(page: Page, locale = 'en') {
  await page.addInitScript((value) => localStorage.setItem('goblin.locale', value), locale);
  await page.goto('/tools/screenshot');
  await expect(page.locator('.screenshot-form')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  sent = [];
  await page.route('**/api/tools/screenshot/devices', (route) =>
    route.fulfill({ json: { devices } }),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

const capture = (page: Page) => page.getByRole('button', { name: 'Capture', exact: true }).click();
const choose = (page: Page, name: string) => page.getByText(name, { exact: true }).click();
const image = (page: Page) => page.getByRole('img', { name: 'Screenshot of the page' });

test('captures a mobile full page as JPEG and downloads screenshot.jpg', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  await choose(page, 'Mobile');
  await choose(page, 'Full page');
  await choose(page, 'JPEG');
  await capture(page);

  await expect(image(page)).toBeVisible();
  await expect(page.getByText('2 × 3 px', { exact: false })).toBeVisible();
  expect(sent).toEqual([
    {
      url: 'https://example.com',
      device: 'mobile',
      fullPage: true,
      format: 'jpeg',
      quality: 80,
    },
  ]);
  await expect(page.getByText('may not be complete', { exact: false })).toBeHidden();

  await choose(page, 'PNG');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('screenshot.jpg');
});

test('says when the page may not be complete', async ({ page }) => {
  await mockCapture(page, 200, 'false');
  await open(page);
  await page.getByLabel('Page URL').fill('https://example.com/');
  await page.getByLabel('Page URL').press('Enter');
  await expect(image(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('may not be complete');
});

test('shows an error by its code', async ({ page }) => {
  await mockCapture(page, 422, 'true', 'TARGET_NOT_FOUND');
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  await capture(page);
  await expect(page.getByRole('alert')).toHaveText(
    'The section or area was not found on the page.',
  );
});

test('checks the fields, then sends a section or an area', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  await capture(page);
  await expect(page.getByLabel('Page URL')).toBeFocused();
  await expect(page.getByText('Enter a web address', { exact: false })).toBeVisible();
  expect(sent).toEqual([]);

  await page.getByLabel('Page URL').fill('example.com');
  await choose(page, 'Section');
  await page.getByLabel('CSS selector').fill('#pricing');
  await capture(page);
  await expect(image(page)).toBeVisible();

  await choose(page, 'Area');
  await page.getByLabel('X', { exact: true }).fill('10');
  await page.getByLabel('Y', { exact: true }).fill('20');
  await page.getByLabel('Width').fill('300');
  await page.getByLabel('Height').fill('200');
  await capture(page);
  await expect.poll(() => sent.length).toBe(2);

  const base = { url: 'https://example.com', device: 'desktop', format: 'png' };
  expect(sent).toEqual([
    { ...base, selector: '#pricing' },
    { ...base, clip: { x: 10, y: 20, width: 300, height: 200 } },
  ]);
});

test('sends a device from the list or a custom size', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  await choose(page, 'Other');
  const select = page.getByLabel('Device name');
  await expect(select.locator('option')).toHaveText([
    'Choose a device',
    'iPhone 15 (393 × 659, 3x)',
  ]);
  await select.selectOption('iPhone 15');
  await capture(page);
  await expect(image(page)).toBeVisible();

  await choose(page, 'Custom');
  await page.getByLabel('Width').fill('1440');
  await page.getByLabel('Height').fill('900');
  await page.getByLabel('Scale').fill('2');
  await capture(page);
  await expect.poll(() => sent.length).toBe(2);

  expect(sent).toEqual([
    { url: 'https://example.com', device: 'iPhone 15', format: 'png' },
    { url: 'https://example.com', width: 1440, height: 900, scale: 2, format: 'png' },
  ]);
});

test('fits a 375 px screen and speaks Vietnamese', async ({ page }) => {
  await mockCapture(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, 'vi');
  await page.getByLabel('Địa chỉ trang (URL)').fill('example.com');
  await choose(page, 'Tự nhập');
  await choose(page, 'Một vùng');
  await choose(page, 'WebP');
  await page.getByRole('button', { name: 'Chụp', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Ảnh chụp trang web' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tải xuống' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('works with the real API: device list and a refused address', async ({ page }) => {
  await page.unroute('**/api/tools/screenshot/devices');
  await open(page);
  await choose(page, 'Other');
  await expect(page.getByLabel('Device name').locator('option[value="iPhone 15 Pro"]')).toHaveCount(
    1,
  );
  await page.getByLabel('Device name').selectOption('iPhone 15 Pro');
  await page.getByLabel('Page URL').fill('http://localhost:3000');
  await capture(page);
  await expect(page.getByRole('alert')).toHaveText(
    'This address is private or local. Use a public web page.',
  );
});
