import type { ScreenshotRequest } from '@goblin/tool-screenshot-shared/request';
import { type CaptureSettings, capturePage, type Screen } from '#/integrations/pageCapture.ts';
import { ScreenshotError } from '#/lib/screenshotError.ts';

const maxImageBytes = 4_400_000;

export async function createScreenshot(
  request: ScreenshotRequest,
  screen: Screen,
  settings: Partial<CaptureSettings>,
  signal: AbortSignal,
) {
  const capture = await capturePage(
    request,
    screen,
    { allowHosts: [], loadMs: 20_000, readyMs: 15_000, deadlineMs: 50_000, ...settings },
    signal,
  );
  if (capture.image.length > maxImageBytes) {
    throw new ScreenshotError('OUTPUT_TOO_LARGE');
  }
  return capture;
}
