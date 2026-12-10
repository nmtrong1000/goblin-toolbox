/*
 * Opens every tool page once before the tests. On a fresh checkout (CI) Vite optimizes each
 * remote's dependencies on the first request and then reloads the page, which takes longer than a
 * test's 5 s expect timeout. Each page is loaded until the remote renders, then loaded again so the
 * reload after optimizing has already happened. Tools come from the Host catalog config.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type FullConfig } from '@playwright/test';

type CatalogConfig = { vaults: { tools: string[] }[] };

function toolSlugs(): string[] {
  const text = readFileSync(resolve(process.cwd(), 'host/catalog.config.json'), 'utf8');
  const config: CatalogConfig = JSON.parse(text);
  return config.vaults.flatMap((vault) => vault.tools);
}

export default async function warmup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? 'http://127.0.0.1:5173';
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL });
  try {
    for (const slug of toolSlugs()) {
      for (let pass = 0; pass < 2; pass += 1) {
        await page.goto(`/tools/${slug}`, { waitUntil: 'networkidle', timeout: 120_000 });
        await page.locator('.tool-skeleton-label').waitFor({ state: 'detached', timeout: 60_000 });
        await page.waitForLoadState('networkidle', { timeout: 60_000 });
      }
    }

    // The first PDF request launches Puppeteer/Chromium in the API; warm it before test timers run.
    const pdfWarmup = await page.request.post('/api/tools/markdown-to-pdf', {
      data: {
        markdown: '# Playwright warmup',
        options: {
          pageSize: 'A4',
          orientation: 'portrait',
          margin: 'normal',
          pageNumbers: false,
          pageNumberPosition: 'center',
          pageNumberFormat: 'current-total',
          font: 'noto-sans',
          theme: 'default',
          colors: { text: '#1d1b18', heading: '#78351f', link: '#a64f35' },
          headingStyle: 'default',
        },
      },
      timeout: 120_000,
    });
    if (!pdfWarmup.ok()) {
      throw new Error(
        `Markdown to PDF warmup failed (${pdfWarmup.status()}): ${await pdfWarmup.text()}`,
      );
    }
  } finally {
    await browser.close();
  }
}
