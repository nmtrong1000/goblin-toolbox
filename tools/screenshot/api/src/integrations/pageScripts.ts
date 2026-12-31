/*
 * These functions are sent to the page as text, so they can use only their arguments and browser
 * globals. Do not name a function inside them: `tsx` wraps named ones in a helper the page lacks.
 * Some pages load a part only while it crosses an edge of the screen, so the scroll steps are small.
 * Above the offset only the height of the page matters, so the steps are a whole screen there.
 * A scroll timeline puts a finished animation back to the scroll position, so it is replaced first.
 * A clip as large as the screen moves the content of a right-to-left page in Chromium, so such an
 * area is scrolled into the screen and captured without a clip. On a phone, Chromium first shows the
 * wrong end of a wide right-to-left page, and scrollHeight is never less than the zoomed-out screen.
 * The time limits inside keep a function from running on after its caller stopped waiting.
 */
import type { ScreenshotRequest } from '@goblin/tool-screenshot-shared/request';

export type Target = Pick<ScreenshotRequest, 'fullPage' | 'offset' | 'selector' | 'clip'>;

export async function waitForLoad(limitMs: number) {
  await Promise.race([
    new Promise((resolve) => {
      if (document.readyState === 'complete') resolve(undefined);
      else addEventListener('load', resolve, { once: true });
    }).then(() => document.fonts.ready),
    new Promise((resolve) => setTimeout(resolve, limitMs)),
  ]);
}

export function isEmptyDocument() {
  const [navigation] = performance.getEntriesByType('navigation');
  return (navigation as PerformanceNavigationTiming).decodedBodySize === 0;
}

export async function scrollThroughPage(target: Target, maxSize: number, limitMs: number) {
  const end = performance.now() + limitMs;
  const bottom = target.selector
    ? 50_000
    : target.clip
      ? target.clip.y + Math.min(target.clip.height, maxSize)
      : target.offset + maxSize / (visualViewport?.scale ?? 1);
  const root = document.scrollingElement ?? document.documentElement;
  let top = 0;
  while (top < Math.min(bottom, root.scrollHeight)) {
    if (performance.now() > end) break;
    scrollTo({ top, behavior: 'instant' });
    top += top + innerHeight < target.offset ? innerHeight : innerHeight / 4;
    await new Promise(requestAnimationFrame);
  }
  if (target.selector !== undefined) {
    try {
      document
        .querySelector(target.selector)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    } catch {
      return;
    }
  }
  scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

export function imagesSettled() {
  return [...document.images].every((image) => image.complete || image.loading === 'lazy');
}

export async function finishAnimations() {
  for (let round = 0; round < 2; round += 1) {
    for (const animation of document.getAnimations()) {
      try {
        if (animation.timeline !== document.timeline) animation.timeline = document.timeline;
        animation.finish();
      } catch {
        animation.cancel();
      }
    }
    await new Promise(requestAnimationFrame);
  }
}

export function measureTarget(target: Target, maxSize: number) {
  const html = document.documentElement;
  const root = document.scrollingElement ?? html;
  const view = visualViewport ?? { scale: 1, width: innerWidth, height: innerHeight };
  const isRightToLeft = getComputedStyle(document.body ?? html).direction === 'rtl';
  const showsWrongEnd = isRightToLeft && innerWidth - view.width > 1;
  if (!target.fullPage && !target.clip && target.selector === undefined && !showsWrongEnd) {
    return 'SCREEN';
  }

  let element: Element | null = null;
  if (target.selector !== undefined) {
    try {
      element = document.querySelector(target.selector);
    } catch {
      return 'INVALID_SELECTOR';
    }
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  const top = target.fullPage || target.clip || element ? 0 : scrollY;
  scrollTo({ top, left: 0, behavior: 'instant' });

  const pageWidth = Math.max(root.scrollWidth, innerWidth);
  const leftOfScreen = isRightToLeft ? pageWidth - innerWidth : 0;
  let box: { left: number; top: number; right: number; bottom: number };
  if (target.clip) {
    const { x, y, width, height } = target.clip;
    box = { left: x, top: y, right: x + width, bottom: y + height };
  } else if (target.selector !== undefined) {
    const rect = element?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return 'NOT_FOUND';
    box = {
      left: Math.floor(rect.left + leftOfScreen + 0.01),
      top: Math.floor(rect.top + 0.01),
      right: Math.ceil(rect.right + leftOfScreen - 0.01),
      bottom: Math.ceil(rect.bottom - 0.01),
    };
  } else {
    let height = target.fullPage ? root.scrollHeight : view.height;
    if (target.fullPage && height <= innerHeight) {
      let contentBottom = view.height;
      for (const item of document.querySelectorAll('*')) {
        contentBottom = Math.max(contentBottom, item.getBoundingClientRect().bottom);
      }
      height = contentBottom - view.height < 1 ? view.height : Math.min(height, contentBottom);
    }
    if (target.offset >= height) return 'NOT_FOUND';
    if (height === view.height && !showsWrongEnd && target.offset === 0) return 'SCREEN';
    const margin = Number.parseFloat(getComputedStyle(html).marginRight);
    const right = html.getBoundingClientRect().right + margin + leftOfScreen;
    return {
      x: isRightToLeft ? Math.max(0, right - view.width) : 0,
      y: top + target.offset,
      width: view.width,
      height: Math.min(height - target.offset, Math.floor(maxSize / view.scale)),
      scale: view.scale,
      pageHeight: height,
    };
  }

  const pageHeight = Math.max(root.scrollHeight, innerHeight);
  const x = Math.max(box.left, 0);
  const y = Math.max(box.top, 0);
  const width = Math.min(box.right - x, pageWidth - x, Math.floor(maxSize));
  const height = Math.min(box.bottom - y, pageHeight - y, Math.floor(maxSize));
  if (width <= 0 || height <= 0) return 'NOT_FOUND';
  if (isRightToLeft && width === view.width && height === view.height && view.scale === 1) {
    scrollTo({ top: y, left: x - leftOfScreen, behavior: 'instant' });
    return 'SCREEN';
  }
  return { x, y, width, height, scale: 1, pageHeight: 0 };
}
