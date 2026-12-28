/*
 * A long poll never ends, so data and code are waited for only while their request is young. An
 * image or a font that never comes makes the page incomplete, so those have no limit here.
 */
import type { HTTPRequest, Page } from 'puppeteer-core';

export type PageNetwork = ReturnType<typeof watchNetwork>;

const visibleFiles = ['image', 'font'];
const codeAndData = ['document', 'script', 'stylesheet', 'xhr', 'fetch'];
const codeAndDataMs = 5000;

export function watchNetwork(page: Page) {
  const pending = new Map<HTTPRequest, number>();
  let mainDocument: HTTPRequest | undefined;
  let lastActivity = 0;

  page.on('request', (request) => {
    if (!/^https?:/.test(request.url())) return;
    lastActivity = performance.now();
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      mainDocument = request;
    }
    pending.set(request, lastActivity);
  });
  const end = (request: HTTPRequest) => {
    if (pending.delete(request) && codeAndData.includes(request.resourceType())) {
      lastActivity = performance.now();
    }
  };
  page.on('requestfinished', end);
  page.on('requestfailed', end);

  const isAwaited = ([request, startedAt]: [HTTPRequest, number]) => {
    if (request.frame()?.detached) return false;
    const type = request.resourceType();
    return (
      visibleFiles.includes(type) ||
      (codeAndData.includes(type) && performance.now() - startedAt < codeAndDataMs)
    );
  };

  return {
    mainDocument: () => mainDocument,
    lastActivity: () => lastActivity,
    filesLoaded: () => ![...pending].some(isAwaited),
    codeLoaded: () =>
      ![...pending].some(
        (entry) => isAwaited(entry) && codeAndData.includes(entry[0].resourceType()),
      ),
  };
}
