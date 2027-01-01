/*
 * Two workers at most: on the dev server each CodeMirror tool page loads 200+ unbundled modules
 * (shared Module Federation packages cannot be pre-bundled), and more parallel browsers push page
 * loads past the 5 s expect timeout. globalSetup opens each tool page first, so a cold Vite
 * dependency cache (CI) is filled before any test starts its timers.
 * The web server stops with SIGTERM: `vercel dev` runs each service in its own process group, and
 * only a signal it can handle lets it stop them. The default SIGKILL left every Vite and tsx
 * process running after each test run.
 */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/tests/**/*.e2e.ts',
  testIgnore: '**/node_modules/**',
  globalSetup: './playwright.warmup.ts',
  forbidOnly: process.env.CI === 'true',
  fullyParallel: false,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'chromium',
    launchOptions:
      process.env.CI === 'true'
        ? {}
        : {
            executablePath:
              process.env.PLAYWRIGHT_CHROME_PATH ??
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          },
  },
  webServer: {
    command: 'pnpm start',
    url: 'http://127.0.0.1:5173/api/tools/markdown-to-pdf/health',
    reuseExistingServer: process.env.CI !== 'true',
    timeout: 120_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
});
