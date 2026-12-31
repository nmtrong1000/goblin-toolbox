import { Router } from 'express';
import { invalidRequestMessage } from '@goblin/server-kit';
import { defaultDevice, screenshotRequestSchema } from '@goblin/tool-screenshot-shared/request';
import type { CaptureSettings } from '#/integrations/pageCapture.ts';
import { ScreenshotError, type ScreenshotErrorCode } from '#/lib/screenshotError.ts';
import { devices, findScreen } from '#/services/devices.ts';
import { createScreenshot } from '#/services/screenshot.ts';

const errorStatus: Record<ScreenshotErrorCode, number> = {
  INVALID_REQUEST: 400,
  URL_NOT_ALLOWED: 400,
  OUTPUT_TOO_LARGE: 413,
  TARGET_NOT_FOUND: 422,
  PAGE_LOAD_FAILED: 502,
};

export function createToolRouter(settings: Partial<CaptureSettings> = {}): Router {
  const router = Router();

  router.get('/devices', (_request, response) => {
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.json({ devices });
  });

  router.post('/', async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const startedAt = performance.now();
    const parsed = screenshotRequestSchema.safeParse(request.body);
    const screen = parsed.success ? findScreen(parsed.data) : undefined;
    if (!parsed.success || !screen) {
      const issues = parsed.error?.issues ?? [
        {
          code: 'custom',
          path: ['device'],
          message: 'Expected a name from GET /api/tools/screenshot/devices',
        },
      ];
      response
        .status(400)
        .json({ code: 'INVALID_REQUEST', message: invalidRequestMessage(issues) });
      return;
    }

    const { device = defaultDevice, width: customWidth, format } = parsed.data;
    const log = (outcome: string, result: object = {}) =>
      process.stdout.write(
        `${JSON.stringify({
          level: 'info',
          event: 'screenshot_capture',
          requestId: request.requestId,
          device: customWidth === undefined ? device : 'custom',
          format,
          ...result,
          outcome,
          durationMs: Math.round(performance.now() - startedAt),
        })}\n`,
      );
    const client = new AbortController();
    response.once('close', () => client.abort());

    try {
      const { image, ready, width, height, pageHeight, nextOffset } = await createScreenshot(
        parsed.data,
        screen,
        settings,
        client.signal,
      );
      log('CAPTURED', { width, height, bytes: image.length, ready });
      response.type(`image/${format}`).setHeader('x-page-ready', String(ready));
      if (pageHeight !== undefined) response.setHeader('x-page-height', String(pageHeight));
      if (nextOffset !== undefined) response.setHeader('x-page-next-offset', String(nextOffset));
      response.send(Buffer.from(image));
    } catch (error) {
      if (client.signal.aborted) {
        log('CLIENT_LEFT');
        return;
      }
      log(error instanceof ScreenshotError ? error.code : 'INTERNAL_ERROR');
      if (!(error instanceof ScreenshotError)) throw error;
      response.status(errorStatus[error.code]).json({ code: error.code, message: error.message });
    }
  });

  return router;
}
