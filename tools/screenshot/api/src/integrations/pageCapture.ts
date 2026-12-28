/*
 * Puppeteer errors contain the URL, and the server log prints the message of an unexpected error,
 * so only the type of such an error leaves this file.
 * Chromium draws wrong rows and columns after 16,384 image pixels.
 * The screenshot of a large area sends a resize event, and a page can block there for ever. Its scripts
 * are stopped only then: `@media (scripting: none)` changes the look of a page without scripts.
 * Chrome refuses some ports itself, so the proxy never sees those addresses and they are checked here.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { getBrowser, messageTooLarge, startPublicProxy } from '@goblin/browser-kit';
import { invalidRequestMessage } from '@goblin/server-kit';
import type { ScreenshotRequest } from '@goblin/tool-screenshot-shared/request';
import type { Browser, HTTPRequest, Page, Viewport } from 'puppeteer-core';
import {
  type PageEvaluator,
  openEvaluator,
  TimeLimitError,
  withLimit,
} from '#/integrations/pageEvaluator.ts';
import { watchNetwork } from '#/integrations/pageNetwork.ts';
import { waitUntilReady } from '#/integrations/pageReadiness.ts';
import { finishAnimations, isEmptyDocument, measureTarget } from '#/integrations/pageScripts.ts';
import { takeTurn } from '#/integrations/screenshotQueue.ts';
import { ScreenshotError } from '#/lib/screenshotError.ts';

export type Screen = { viewport: Viewport; userAgent?: string };
export type CaptureSettings = {
  allowHosts: string[];
  loadMs: number;
  readyMs: number;
  deadlineMs: number;
};

type PublicProxy = Awaited<ReturnType<typeof startPublicProxy>>;

const maxImageSide = 16_000;
const maxImagePixels = 50_000_000;
const largeImagePixels = 5_000_000;
const captureMs = 10_000;
const pageCheckMs = 500;
const closeMs = 2000;

export async function capturePage(
  request: ScreenshotRequest,
  screen: Screen,
  settings: CaptureSettings,
  client: AbortSignal,
) {
  const deadline = AbortSignal.timeout(settings.deadlineMs);
  const signal = AbortSignal.any([client, deadline]);
  const ended = new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });
  ended.catch(() => undefined);
  try {
    signal.throwIfAborted();
    const browser = await Promise.race([getBrowser({ untrustedPages: true }), ended]);
    return await captureInContext(browser, request, screen, settings, signal, ended);
  } catch (error) {
    if (!client.aborted && (deadline.aborted || error instanceof TimeLimitError)) {
      throw new ScreenshotError('PAGE_LOAD_FAILED', 'The page could not be captured in time.');
    }
    throw error;
  }
}

async function captureInContext(
  browser: Browser,
  request: ScreenshotRequest,
  screen: Screen,
  settings: CaptureSettings,
  signal: AbortSignal,
  ended: Promise<never>,
) {
  const proxy = await startPublicProxy({ allowHosts: settings.allowHosts });
  const opening = browser.createBrowserContext({
    proxyServer: proxy.url,
    proxyBypassList: ['<-loopback>'],
    downloadBehavior: { policy: 'deny' },
  });
  const capture = async () => {
    const context = await opening;
    const page = await context.newPage();
    context.on('targetcreated', (target) => {
      void target
        .page()
        .then((popup) => popup?.close())
        .catch(() => undefined);
    });
    return captureUrl(page, proxy, request, screen, settings, signal);
  };
  try {
    return await Promise.race([capture(), ended]);
  } catch (error) {
    if (error instanceof ScreenshotError || error instanceof TimeLimitError) throw error;
    if (error instanceof Error && error.message.includes(messageTooLarge)) {
      throw new ScreenshotError('OUTPUT_TOO_LARGE');
    }
    const type = error instanceof Error ? error.constructor.name : typeof error;
    throw new Error(`The capture failed: ${type}`);
  } finally {
    const closing = opening.then((context) => context.close());
    await Promise.all([withLimit(closing, closeMs).catch(() => undefined), proxy.close()]);
  }
}

async function captureUrl(
  page: Page,
  proxy: PublicProxy,
  { url, delay, format, quality, ...target }: ScreenshotRequest,
  { viewport, userAgent }: Screen,
  { loadMs, readyMs }: CaptureSettings,
  signal: AbortSignal,
) {
  const { width, height, deviceScaleFactor = 1 } = viewport;
  const maxSize = maxImageSide / deviceScaleFactor;
  if (userAgent) await page.setUserAgent({ userAgent });
  await page.setViewport(viewport);
  const evaluator = await openEvaluator(page, proxy.close);
  const network = watchNetwork(page);
  page.on('dialog', (dialog) => void dialog.dismiss().catch(() => undefined));

  const loaded = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: loadMs }).then(
    () => true,
    () => false,
  );
  await checkMainDocument(network.mainDocument(), proxy, evaluator, loaded);

  const ready = await waitUntilReady(evaluator, network, target, maxSize, readyMs, signal);
  if (!ready) await evaluator.evaluateOrStopPage(finishAnimations, []).catch(() => undefined);
  await sleep(delay, undefined, { signal });
  await checkMainDocument(network.mainDocument(), proxy, evaluator, true);

  const area = await evaluator.evaluateOrStopPage(measureTarget, [target, maxSize]);
  if (area === 'INVALID_SELECTOR') {
    const issue = { code: 'custom', path: ['selector'], message: 'Expected a valid CSS selector' };
    throw new ScreenshotError('INVALID_REQUEST', invalidRequestMessage([issue]));
  }
  if (area === 'NOT_FOUND') throw new ScreenshotError('TARGET_NOT_FOUND');

  const clip = area === 'SCREEN' ? undefined : area;
  const imageScale = (clip?.scale ?? 1) * deviceScaleFactor;
  const size = {
    width: Math.round((clip?.width ?? width) * imageScale),
    height: Math.round((clip?.height ?? height) * imageScale),
  };
  if (size.width * size.height > maxImagePixels) throw new ScreenshotError('OUTPUT_TOO_LARGE');
  const takeImage = async () => {
    signal.throwIfAborted();
    const screenshot = page.screenshot({
      type: format,
      ...(format === 'png' ? {} : { quality }),
      ...(clip ? { clip, captureBeyondViewport: true } : {}),
    });
    let isTaken = false;
    const keepPageRunning = async () => {
      while (!isTaken) {
        await sleep(pageCheckMs);
        if (!isTaken) await evaluator.evaluateOrStopPage(() => true, []);
      }
    };
    void keepPageRunning().catch(() => undefined);
    return withLimit(screenshot, captureMs).finally(() => {
      isTaken = true;
    });
  };
  const isLarge = size.width * size.height > largeImagePixels;
  const image = await (isLarge ? takeTurn(takeImage) : takeImage());
  return { image, ready: ready && !proxy.isOverLimit(), ...size };
}

async function checkMainDocument(
  request: HTTPRequest | undefined,
  proxy: PublicProxy,
  { evaluate }: PageEvaluator,
  loaded: boolean,
) {
  const failure = request?.failure()?.errorText ?? '';
  if (request) {
    const refusedByChrome = /ERR_(UNSAFE_PORT|BLOCKED_BY_CLIENT)/.test(failure);
    if (
      proxy.isBlocked(request.url()) ||
      (refusedByChrome && (await proxy.isPrivate(request.url())))
    ) {
      throw new ScreenshotError('URL_NOT_ALLOWED');
    }
  }
  const failed = !loaded || (failure !== '' && failure !== 'net::ERR_ABORTED');
  const isError = (request?.response()?.status() ?? 0) >= 400;
  if (failed || (isError && (await evaluate(isEmptyDocument, [], 1000).catch(() => false)))) {
    throw new ScreenshotError('PAGE_LOAD_FAILED');
  }
}
