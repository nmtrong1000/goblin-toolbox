/*
 * `vercel dev` sets VERCEL=1 too, so VERCEL_ENV tells a real Vercel function (Linux, @sparticuz/chromium)
 * apart from local development, which uses the Chrome installed on the machine.
 * Chrome is launched over a pipe so it exits with the Node process even when that process is killed
 * hard; a WebSocket launch leaves a detached Chrome running after the dev server dies.
 * WebRTC sends UDP around a proxy. Each build reads only one of the two switches that stop it: Chrome
 * the first, the headless shell in @sparticuz/chromium the "force" one.
 * HttpsFirstBalancedMode makes local Chrome refuse sites without https in a proxied context.
 * Checker imaging draws a loaded `decoding="async"` image a frame later, so a screenshot can miss it.
 * GPU compositing in @sparticuz/chromium repeats the start of the page after 8,192 image pixels.
 * Popups that open popups can fill the memory. The headless shell reads --block-new-web-contents; Chrome
 * blocks them itself unless Puppeteer adds --disable-popup-blocking.
 * Untrusted pages also need the web security that @sparticuz/chromium turns off, and browser contexts,
 * which crash with --single-process. Trusted pages keep that switch because it is faster.
 * The mode belongs to the process: the first call that starts the browser decides it.
 */
import { existsSync } from 'node:fs';
import type { Readable } from 'node:stream';
import type { Browser } from 'puppeteer-core';
import { limitMessages } from '#/messageLimit.ts';

const unsafeArgs = [
  '--single-process',
  '--disable-web-security',
  '--allow-running-insecure-content',
  '--disable-site-isolation-trials',
];
const untrustedPageArgs = [
  '--webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--disable-features=HttpsFirstBalancedMode',
  '--disable-checker-imaging',
  '--disable-gpu-compositing',
  '--block-new-web-contents',
];

let running: Promise<Browser> | undefined;

export async function getBrowser({ untrustedPages = false } = {}): Promise<Browser> {
  const known = running;
  const browser = await known?.catch(() => undefined);
  if (!running || (running === known && !browser?.connected))
    running = launchBrowser(untrustedPages);
  return running;
}

async function launchBrowser(untrustedPages: boolean) {
  const localChrome = localChromePath();
  const puppeteer = (await import('puppeteer-core')).default;
  const launchOptions = localChrome
    ? { args: ['--no-sandbox', '--disable-setuid-sandbox'], executablePath: localChrome }
    : await (async () => {
        const chromium = (await import('@sparticuz/chromium')).default;
        return { args: chromium.args, executablePath: await chromium.executablePath() };
      })();
  const browser = await puppeteer.launch({
    ...launchOptions,
    args: untrustedPages
      ? [...launchOptions.args.filter((arg) => !unsafeArgs.includes(arg)), ...untrustedPageArgs]
      : launchOptions.args,
    ignoreDefaultArgs: untrustedPages && ['--disable-popup-blocking'],
    headless: true,
    pipe: true,
  });
  if (untrustedPages) limitMessages(browser.process()?.stdio[4] as Readable);
  return browser;
}

function localChromePath() {
  if (
    process.env.CI === 'true' ||
    (process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'development')
  ) {
    return undefined;
  }
  if (process.env.LOCAL_CHROME_PATH && existsSync(process.env.LOCAL_CHROME_PATH)) {
    return process.env.LOCAL_CHROME_PATH;
  }
  const candidates =
    process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : process.platform === 'win32'
        ? ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((candidate) => existsSync(candidate));
}
