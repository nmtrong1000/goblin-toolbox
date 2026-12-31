/*
 * Runs against the real API. Images are drawn in the page; bytes added after the end of a JPEG are
 * ignored by decoders, which is how a file of an exact size is made.
 */
import { type Page, expect, test } from '@playwright/test';

const apiRoute = '**/api/tools/image-shrink?*';

type Fixture = { name: string; width?: number; height?: number; size?: number; text?: string };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('goblin.locale', 'en'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tools/image-shrink');
  await expect(page.getByRole('heading', { name: 'Image Shrink', level: 1 })).toBeVisible();
});

function countRequests(page: Page) {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/tools/image-shrink')) sent.push(request.url());
  });
  return sent;
}

async function dropImage(page: Page, fixture: Fixture) {
  const transfer = await page.evaluateHandle(
    async ({ name, width = 80, height = 60, size, text }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      canvas.getContext('2d')?.fillRect(0, 0, width / 2, height / 2);
      const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg'));
      const parts: BlobPart[] = [text ?? jpeg ?? ''];
      if (size && jpeg) parts.push(new Uint8Array(size - jpeg.size));
      const data = new DataTransfer();
      data.items.add(new File(parts, name));
      return data;
    },
    fixture,
  );
  await page
    .locator('.common-file-drop, [data-pane=original]:not(:has(.common-file-drop))')
    .dispatchEvent('drop', { dataTransfer: transfer });
}

test('T5: shows both sizes and downloads the result', async ({ page }) => {
  await expect(page.getByText(/up to 4.4 MB.*sent to our server and not kept/)).toBeVisible();
  await dropImage(page, { name: 'photo.jpg', width: 4000, height: 3000 });
  const captions = page.locator('.image-shrink-facts');
  await expect(captions.first()).toHaveText(/4000 × 3000 px · [\d.,]+ (kB|MB)/);
  await expect(page.locator('.image-shrink-change')).toHaveText(/^\d+% smaller$/);
  await expect(captions.last()).toHaveText(/1568 × 1176 px · [\d.,]+ (kB|MB)/);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('photo-small.jpg');
});

test('T8: refuses a file that is too large or not an image without a request', async ({ page }) => {
  const sent = countRequests(page);

  await dropImage(page, { name: 'large.jpg', size: 4_400_001 });
  await expect(page.getByRole('alert')).toContainText('larger than 4,400,000 bytes');

  await dropImage(page, { name: 'notes.png', text: 'just some notes' });
  await expect(page.getByRole('alert')).toContainText('not a PNG, JPEG or WebP image');
  expect(sent).toEqual([]);

  await dropImage(page, { name: 'exact.jpg', size: 4_400_000 });
  await expect(page.getByRole('img', { name: 'Shrunk image of exact.jpg' })).toBeVisible();
  expect(sent).toHaveLength(1);
});

test('a changed option gives a new result by itself, in the same place', async ({ page }) => {
  const sent = countRequests(page);
  const workspace = page.locator('.image-shrink-workspace');
  const before = await workspace.boundingBox();
  await dropImage(page, { name: 'photo.jpg', width: 800, height: 600 });
  await expect(page.getByRole('status')).toHaveText('The result is ready.');
  expect(sent).toHaveLength(1);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Longest edge (px)').pressSequentially('0');
  await expect(page.getByText('Enter a whole number from 64 to 4096.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeDisabled();
  await page.getByLabel('Longest edge (px)').fill('');
  await page.getByLabel('Longest edge (px)').pressSequentially('400', { delay: 50 });
  await expect(page.getByText('400 × 300')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeEnabled();
  expect(sent).toHaveLength(2);
  expect(await workspace.boundingBox()).toEqual(before);
  const stages = page.locator('.image-shrink-scroll');
  const [original, result] = [
    await stages.first().boundingBox(),
    await stages.last().boundingBox(),
  ];
  expect([result?.y, result?.height]).toEqual([original?.y, original?.height]);

  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Longest edge (px)')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Settings' })).toContainText('400 px · Keep · 80');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByText('No result yet')).toBeVisible();
  await expect(page.getByText('Drop an image or choose a file')).toBeVisible();
});

test('a long image scrolls and the result is never shown larger than it is', async ({ page }) => {
  await dropImage(page, { name: 'long.jpg', width: 800, height: 4000 });
  await expect(page.getByRole('status')).toHaveText('The result is ready.');
  const images = page.locator('.image-shrink-image');
  await expect(page.getByText('314 × 1568 px')).toBeVisible();
  expect((await images.first().boundingBox())?.width).toBeGreaterThan(450);
  expect((await images.last().boundingBox())?.width).toBe(314);
  const pane = page.locator('.image-shrink-scroll').last();
  expect(await pane.evaluate((area) => area.scrollHeight > area.clientHeight)).toBe(true);
});

test('a half typed number is not sent; Enter sends it', async ({ page }) => {
  const sent = countRequests(page);
  await dropImage(page, { name: 'photo.jpg', width: 800, height: 600 });
  await expect(page.getByRole('status')).toHaveText('The result is ready.');
  await page.getByRole('button', { name: 'Settings' }).click();

  const quality = page.getByLabel('Quality (1–100)');
  await quality.fill('0');
  await expect(page.getByText('Correct the settings to get a result.')).toBeVisible();
  await quality.fill('80');
  await quality.press('End');
  await quality.press('Backspace');
  await page.waitForTimeout(900);
  expect(sent).toHaveLength(1);
  await expect(page.getByText('Shrinking…')).toHaveCount(0);

  await quality.press('5');
  await quality.press('Enter');
  await expect.poll(() => sent.length, { timeout: 1000 }).toBe(2);
  expect(sent[1]).toContain('quality=85');
  await expect(page.getByRole('status')).toHaveText('The result is ready.');
});

test('a slow request shows on the button, like in the other tools', async ({ page }) => {
  await page.route(apiRoute, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await dropImage(page, { name: 'photo.jpg' });
  await expect(page.getByRole('button', { name: 'Shrinking…' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download' })).toBeEnabled();
});

test('warns when the result has more bytes than the original', async ({ page }) => {
  await page.route(apiRoute, (route) =>
    route.fulfill({ contentType: 'image/png', body: Buffer.alloc(2_000_000) }),
  );
  await dropImage(page, { name: 'photo.jpg' });
  await expect(page.getByText('Larger than the original. Try WebP or JPEG.')).toBeVisible();
  await expect(page.locator('.image-shrink-change')).toHaveText(/^[\d,]+% larger$/);
});

test('a second file replaces the first even when the first answer is slow', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route(apiRoute, async (route) => {
    calls += 1;
    if (calls === 1) await held;
    await route.continue().catch(() => {});
  });

  await dropImage(page, { name: 'first.jpg', width: 640, height: 480 });
  await expect.poll(() => calls).toBe(1);
  await dropImage(page, { name: 'second.jpg', width: 320, height: 240 });
  await expect(page.getByRole('img', { name: 'Shrunk image of second.jpg' })).toBeVisible();

  release();
  await expect(page.getByRole('img', { name: 'Shrunk image of first.jpg' })).toBeHidden();
  await expect(page.getByRole('img', { name: 'Shrunk image of second.jpg' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the file picker offers only images and shrinks the chosen one', async ({ page }) => {
  const picker = page.getByLabel('Open image');
  await expect(picker).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');
  const buffer = await page.screenshot({ type: 'jpeg' });
  await picker.setInputFiles({ name: 'picked.jpg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByRole('img', { name: 'Shrunk image of picked.jpg' })).toBeVisible();
});

test('an image the API cannot read keeps the original and gives no result', async ({ page }) => {
  const buffer = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 0x41)]);
  await page
    .locator('.common-file-drop input')
    .setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByRole('alert')).toContainText('Could not shrink the image');
  await expect(page.getByRole('alert')).toContainText('This image is damaged or cannot be read.');
  await expect(page.getByRole('heading', { name: 'Original' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' })).toBeHidden();
  const again = page.waitForRequest(apiRoute);
  await page.getByRole('button', { name: 'Try again' }).click();
  await again;
});
