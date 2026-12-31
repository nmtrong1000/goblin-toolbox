import type { ScreenshotRequest } from '@goblin/tool-screenshot-shared/request';
import { type CaptureSettings, capturePage, type Screen } from '#/integrations/pageCapture.ts';

export function createScreenshot(
  request: ScreenshotRequest,
  screen: Screen,
  settings: Partial<CaptureSettings>,
  signal: AbortSignal,
) {
  return capturePage(
    request,
    screen,
    { allowHosts: [], loadMs: 20_000, readyMs: 15_000, deadlineMs: 50_000, ...settings },
    signal,
  );
}
