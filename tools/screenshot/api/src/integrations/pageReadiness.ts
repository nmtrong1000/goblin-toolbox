/*
 * A page can move on to another document while it is prepared. Then every step starts again on the
 * new document, inside the same time limit.
 * Late scripts often decide what loads on scroll, so they get a moment before the page is scrolled.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import type { PageEvaluator } from '#/integrations/pageEvaluator.ts';
import type { PageNetwork } from '#/integrations/pageNetwork.ts';
import {
  finishAnimations,
  imagesSettled,
  scrollThroughPage,
  type Target,
  waitForLoad,
} from '#/integrations/pageScripts.ts';

const loadEventMs = 5000;
const quietMs = 500;
const quietBeforeScrollMs = 250;
const pollMs = 25;

export async function waitUntilReady(
  { evaluate }: PageEvaluator,
  network: PageNetwork,
  target: Target,
  maxSize: number,
  readyMs: number,
  signal: AbortSignal,
) {
  const deadline = performance.now() + readyMs;
  const timeLeft = () => deadline - performance.now();
  const scrolls = target.fullPage || target.selector !== undefined || target.clip !== undefined;

  while (timeLeft() > 0) {
    const document = network.mainDocument();
    try {
      await evaluate(waitForLoad, [loadEventMs], timeLeft());
      if (scrolls) {
        const loadedAt = performance.now();
        while (
          performance.now() - loadedAt < Math.min(loadEventMs, timeLeft()) &&
          (!network.codeLoaded() ||
            performance.now() - Math.max(network.lastActivity(), loadedAt) < quietBeforeScrollMs)
        ) {
          await sleep(pollMs, undefined, { signal });
        }
        await evaluate(scrollThroughPage, [target, maxSize, timeLeft()], timeLeft());
      }
      const preparedAt = performance.now();
      const isQuiet = () =>
        network.filesLoaded() &&
        performance.now() - Math.max(network.lastActivity(), preparedAt) >= quietMs;
      while (!isQuiet() || !(await evaluate(imagesSettled, [], timeLeft())) || !isQuiet()) {
        if (timeLeft() <= 0) return false;
        await sleep(pollMs, undefined, { signal });
      }
      await evaluate(finishAnimations, [], timeLeft());
      if (network.mainDocument() === document) return true;
    } catch {
      await sleep(pollMs, undefined, { signal });
    }
  }
  return false;
}
