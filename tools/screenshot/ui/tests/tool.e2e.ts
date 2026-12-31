/*
 * The API refuses local fixture pages and tests use no network, so both endpoints are mocked: the
 * tests check the body the page sends and what it does with the answer. The last test uses the real
 * API, with requests that need no network. `mockParts` answers like a page of 6 px in parts of 3 px.
 */
import { readFile } from 'node:fs/promises';
import { type Page, type Route, expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';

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
  await expect(page.locator('.screenshot-window')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  sent = [];
  await page.route('**/api/tools/screenshot/devices', (route) =>
    route.fulfill({ json: { devices } }),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

const capture = (page: Page) => page.getByRole('button', { name: 'Capture', exact: true }).click();
const choose = (page: Page, option: string) => page.getByText(option, { exact: true }).click();
const image = (page: Page) => page.getByRole('img', { name: 'Screenshot of the page' });

test('turns the address bar red for a wrong URL, without a visible message', async ({ page }) => {
  await open(page);
  await capture(page);
  const url = page.getByLabel('Page URL');
  await expect(url).toHaveCSS('border-top-color', 'rgb(166, 79, 53)');
  await expect(url).toHaveAccessibleDescription(/Enter a web address/);
  const message = await page.getByText('Enter a web address', { exact: false }).boundingBox();
  expect(message?.width).toBe(1);
});

test('draws the chosen device and the custom area, also on the image', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  const frame = page.locator('.screenshot-device');
  const area = page.locator('.screenshot-mark-area');
  await expect(frame).toHaveAttribute('data-kind', 'desktop');
  await choose(page, 'Mobile');
  await expect(frame).toHaveAttribute('data-kind', 'phone');
  await expect(page.getByText('390 × 844')).toBeVisible();
  const ratio = async () => {
    const box = await page.locator('.screenshot-preview').boundingBox();
    return ((box?.height ?? 0) / (box?.width ?? 1)).toFixed(1);
  };
  await expect.poll(ratio).toBe('2.2');
  await choose(page, 'Full page');
  await expect(page.locator('.screenshot-more-below')).toBeVisible();
  expect(await ratio()).toBe('2.2');
  await choose(page, 'Custom area');
  await page.getByLabel('Width').fill('300');
  await expect(area).toHaveAttribute('width', '300');

  await choose(page, 'First screen');
  await page.getByLabel('Page URL').fill('example.com');
  const topBefore = (await frame.boundingBox())?.y;
  await capture(page);
  await expect(image(page)).toBeVisible();
  expect((await frame.boundingBox())?.y).toBe(topBefore);
  await expect(area).toHaveCount(0);
  await choose(page, 'Custom area');
  await expect(area).toHaveCount(1);
  await choose(page, 'Desktop');
  await expect(area).toHaveCount(0);
  await expect(frame).toHaveAttribute('data-kind', 'phone');
});

test('keeps more options closed until needed or until a field in it is wrong', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  const toggle = page.getByRole('button', { name: 'More options' });
  await expect(page.getByLabel('Extra wait (ms)')).toBeHidden();
  const quality = page.getByLabel('Quality (1–100)');
  await toggle.click();
  await quality.fill('101');
  await quality.blur();
  await expect(page.getByText('from 1 to 100', { exact: false })).toBeVisible();
  await choose(page, 'PNG');
  await expect(quality).toBeDisabled();
  await expect(page.getByText('from 1 to 100', { exact: false })).toBeHidden();
  await choose(page, 'JPEG');
  await quality.fill('60');
  await page.getByLabel('Extra wait (ms)').fill('9000');
  await toggle.click();
  await expect(page.getByText('from 0 to 5000', { exact: false })).toBeVisible();
  await page.getByLabel('Extra wait (ms)').fill('500');
  await page.getByLabel('Page URL').fill('example.com');
  await capture(page);
  await expect(image(page)).toBeVisible();
  expect(sent).toEqual([
    { url: 'https://example.com', device: 'desktop', format: 'jpeg', quality: 60, delay: 500 },
  ]);
});

test('works without the device list and loads it again when the list opens', async ({ page }) => {
  await page.unroute('**/api/tools/screenshot/devices');
  await page.route('**/api/tools/screenshot/devices', (route) => route.abort());
  await open(page);
  await choose(page, 'Mobile');
  await page.unroute('**/api/tools/screenshot/devices');
  await page.route('**/api/tools/screenshot/devices', (route) =>
    route.fulfill({ json: { devices } }),
  );
  await page.getByRole('button', { name: 'More devices' }).click();
  await expect(page.getByRole('option', { name: 'iPhone 15' })).toBeVisible();
});

test('captures a mobile full page as JPEG and downloads it with the site and time as name', async ({
  page,
}) => {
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
  expect(download.suggestedFilename()).toMatch(/^example\.com-\d{8}-\d{6}\.jpg$/);
});

test('says when the page may not be complete', async ({ page }) => {
  await mockCapture(page, 200, 'false');
  await open(page);
  await page.getByLabel('Page URL').fill('https://example.com/');
  await page.getByLabel('Page URL').press('Enter');
  await expect(image(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('may not be complete');
});

async function mockParts(page: Page, second: (route: Route) => Promise<void>) {
  await page.route('**/api/tools/screenshot', (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.offset) return second(route);
    const headers = { 'x-page-height': '6', 'x-page-next-offset': '3' };
    return route.fulfill({ body: png, contentType: 'image/png', headers });
  });
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  await choose(page, 'Full page');
  await capture(page);
}

test('captures a long page in parts and downloads them as a ZIP', async ({ page }) => {
  await mockParts(page, (route) => route.fulfill({ body: png, contentType: 'image/png' }));
  await expect(page.getByText('2 × 6 px', { exact: false })).toContainText('2 images');
  await expect(page.locator('.screenshot-image')).toHaveCount(2);
  const base = { url: 'https://example.com', device: 'desktop', format: 'webp', quality: 80 };
  expect(sent).toEqual([
    { ...base, fullPage: true },
    { ...base, fullPage: true, offset: 3 },
  ]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download ZIP' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^example\.com-\d{8}-\d{6}\.zip$/);
  const files = Object.entries(unzipSync(await readFile(await download.path())));
  expect(files.map(([name]) => name.slice(-8))).toEqual(['-01.webp', '-02.webp']);
  for (const [, content] of files) expect(Buffer.from(content)).toEqual(png);
});

test('keeps the captured parts after Stop', async ({ page }) => {
  await mockParts(page, () => new Promise(() => undefined));
  await expect(page.getByRole('status')).toContainText('Capturing part 2 of 2');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  await expect(image(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(image(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('only the first 50% of the page');
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
});

test('tries a failed part again, then keeps the parts before it', async ({ page }) => {
  await mockParts(page, (route) =>
    route.fulfill({ status: 502, json: { code: 'PAGE_LOAD_FAILED', message: 'mock' } }),
  );
  await expect(page.getByRole('alert')).toContainText('The page did not load.');
  await expect(page.getByRole('status')).toContainText('only the first 50% of the page');
  await expect(image(page)).toBeVisible();
  expect(sent).toHaveLength(3);
});

test('shows an error by its code', async ({ page }) => {
  await mockCapture(page, 422, 'true', 'TARGET_NOT_FOUND');
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  await capture(page);
  await expect(page.getByRole('alert')).toHaveText(
    'The element or area was not found on the page.',
  );
});

test('checks the fields, then sends a section or an area', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  await capture(page);
  await expect(page.getByLabel('Page URL')).toBeFocused();
  await expect(page.getByLabel('Page URL')).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toEqual([]);

  await page.getByLabel('Page URL').fill('example.com');
  await choose(page, 'One element');
  await page.getByLabel('CSS selector', { exact: true }).fill('#pricing');
  await capture(page);
  await expect(image(page)).toBeVisible();

  await choose(page, 'Custom area');
  await page.getByLabel('X (px)', { exact: true }).fill('10');
  await page.getByLabel('Y (px)', { exact: true }).fill('20');
  await page.getByLabel('Width').fill('300');
  await page.getByLabel('Height').fill('200');
  await capture(page);
  await expect.poll(() => sent.length).toBe(2);

  const base = { url: 'https://example.com', device: 'desktop', format: 'webp', quality: 80 };
  expect(sent).toEqual([
    { ...base, selector: '#pricing' },
    { ...base, clip: { x: 10, y: 20, width: 300, height: 200 } },
  ]);
});

test('sends a device from the list or a custom size', async ({ page }) => {
  await mockCapture(page);
  await open(page);
  await page.getByLabel('Page URL').fill('example.com');
  const picker = page.getByRole('button', { name: 'More devices' });
  await picker.click();
  const search = page.getByRole('combobox', { name: 'Search devices' });
  await expect(search).toBeFocused();
  await search.fill('nokia');
  await expect(page.getByText('No device found.')).toBeVisible();
  await search.press('Escape');
  await expect(search).toBeHidden();
  await expect(picker).toBeFocused();
  await picker.click();
  await search.fill('393 iph');
  await search.press('Enter');
  await expect(search).toBeHidden();
  await expect(picker).toHaveText('More devicesiPhone 15');
  expect(sent).toEqual([]);
  await expect(page.getByText('393 × 659 px', { exact: true })).toBeVisible();
  await capture(page);
  await expect(image(page)).toBeVisible();

  await choose(page, 'Custom size');
  await page.getByLabel('Width').fill('1440');
  await page.getByLabel('Height').fill('900');
  await page.getByLabel('Scale').fill('2');
  await capture(page);
  await expect.poll(() => sent.length).toBe(2);

  expect(sent).toEqual([
    { url: 'https://example.com', device: 'iPhone 15', format: 'webp', quality: 80 },
    { url: 'https://example.com', width: 1440, height: 900, scale: 2, format: 'webp', quality: 80 },
  ]);
});

test('fits a 375 px screen and speaks Vietnamese', async ({ page }) => {
  await mockCapture(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, 'vi');
  await page.getByLabel('Địa chỉ trang (URL)').fill('example.com');
  await choose(page, 'Tự nhập kích thước');
  await choose(page, 'Vùng tự nhập');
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
  await page.getByRole('button', { name: 'More devices' }).click();
  await page.getByRole('option', { name: 'iPhone 15 Pro 393 × 659', exact: true }).click();
  await page.getByLabel('Page URL').fill('http://localhost:3000');
  await capture(page);
  await expect(page.getByRole('alert')).toHaveText(
    'This address is private or local. Use a public web page.',
  );
});
