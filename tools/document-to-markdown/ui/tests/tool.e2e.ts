import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Page, expect, test } from '@playwright/test';

const toolPath = '/tools/document-to-markdown';
const apiPath = '**/api/tools/document-to-markdown';
const report = resolve(process.cwd(), 'tools/document-to-markdown/api/tests/fixtures/report.docx');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('goblin.locale', 'en'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(toolPath);
  await expect(page.getByRole('heading', { name: 'Document to Markdown', level: 1 })).toBeVisible();
  await expect(page.getByText('Drop a file here, or choose one')).toBeVisible();
  await expect(page.getByText('sent to the server to be converted. It is not kept.')).toBeVisible();
});

function fileInput(page: Page) {
  return page.getByLabel('Drop a file here, or choose one');
}

function viewer(page: Page) {
  return page.getByRole('textbox', { name: /^Markdown of / });
}

async function choose(page: Page, name: string, text = '<h1>x</h1>') {
  await fileInput(page).setInputFiles({ name, mimeType: '', buffer: Buffer.from(text) });
}

async function downloadedText(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}

test('a dropped Word file is shown, copied and downloaded', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const data = readFileSync(report).toString('base64');
  const transfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([bytes], 'report.docx'));
    return dataTransfer;
  }, data);
  const zone = page.getByText('Drop a file here, or choose one');
  await zone.dispatchEvent('dragenter', { dataTransfer: transfer });
  await zone.dispatchEvent('drop', { dataTransfer: transfer });

  await expect(viewer(page)).toContainText('# Báo cáo quý 4');
  await expect(page.getByRole('heading', { name: 'report.md' })).toBeVisible();

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('# Báo cáo quý 4');

  const download = await downloadedText(page);
  expect(download.name).toBe('report.md');
  expect(download.text).toBe(copied);
});

test('a second chosen file replaces the first', async ({ page }) => {
  await choose(page, 'first.html', '<h1>First file</h1>');
  await expect(viewer(page)).toContainText('# First file');
  await choose(page, 'second.HTML', '<h1>Second file</h1>');
  await expect(viewer(page)).toContainText('# Second file');
  await expect(viewer(page)).not.toContainText('First file');
  expect((await downloadedText(page)).name).toBe('second.md');
});

test('Clear removes the result, and the same file works again', async ({ page }) => {
  await choose(page, 'first.html', '<h1>First file</h1>');
  await expect(viewer(page)).toContainText('# First file');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(viewer(page)).toHaveCount(0);
  await expect(page.getByText('first.html is converted.')).toHaveCount(0);
  await expect(fileInput(page)).toBeFocused();
  await choose(page, 'first.html', '<h1>First file</h1>');
  await expect(viewer(page)).toContainText('# First file');
});

test('the file chooser opens with the keyboard', async ({ page }) => {
  await fileInput(page).focus();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.keyboard.press('Space'),
  ]);
  await chooser.setFiles({ name: 'key.html', mimeType: '', buffer: Buffer.from('<h1>Keys</h1>') });
  await expect(viewer(page)).toContainText('# Keys');
});

test('an unsupported or too large file sends no request', async ({ page }) => {
  let requests = 0;
  await page.route(apiPath, (route) => {
    requests += 1;
    return route.fulfill({ contentType: 'text/markdown', body: 'old result' });
  });
  await choose(page, 'good.pdf');
  await expect(viewer(page)).toContainText('old result');

  await choose(page, 'notes.txt');
  await expect(page.getByRole('alert')).toContainText(
    'Only PDF, Word (.docx) and HTML files work.',
  );
  await expect(viewer(page)).toBeHidden();

  await choose(page, 'big.pdf', 'x'.repeat(4_400_001));
  await expect(page.getByRole('alert')).toContainText('The file is too large');
  expect(requests).toBe(1);
});

test('an API error is explained and the same file works again', async ({ page }) => {
  let requests = 0;
  await page.route(apiPath, (route) => {
    requests += 1;
    return requests === 1
      ? route.fulfill({ status: 422, json: { code: 'NO_TEXT_FOUND', message: 'No text' } })
      : route.fulfill({ contentType: 'text/markdown', body: 'now it works' });
  });
  await choose(page, 'scan.pdf');
  await expect(page.getByRole('alert')).toContainText('The file may be a scan');
  await choose(page, 'scan.pdf');
  await expect(viewer(page)).toContainText('now it works');
  await expect(page.getByRole('alert')).toBeHidden();
});

test('a slow first answer does not replace the second', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  let delivered = () => {};
  const answered = new Promise<void>((done) => (delivered = done));
  let requests = 0;
  await page.route(apiPath, async (route) => {
    requests += 1;
    if (requests > 1) return route.fulfill({ contentType: 'text/markdown', body: 'second answer' });
    await held;
    await route.fulfill({ contentType: 'text/markdown', body: 'first answer' });
    delivered();
  });
  await choose(page, 'slow.pdf');
  await expect(page.getByRole('status').filter({ hasText: 'Converting slow.pdf' })).toBeVisible();
  await choose(page, 'fast.pdf');
  await expect(viewer(page)).toContainText('second answer');
  release();
  await answered;
  await expect(viewer(page)).toContainText('second answer');
  await expect(page.getByRole('heading', { name: 'fast.md' })).toBeVisible();
});
