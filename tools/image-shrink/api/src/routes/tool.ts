import { Router } from 'express';
import { invalidRequestMessage } from '@goblin/server-kit';
import { shrinkOptionsSchema } from '@goblin/tool-image-shrink-shared/options';
import {
  ShrinkError,
  shrinkImage,
  type ImageFacts,
  type ShrinkErrorCode,
} from '#/services/shrink.ts';

const router: Router = Router();

const errorStatus: Record<ShrinkErrorCode, number> = {
  INVALID_IMAGE: 400,
  UNSUPPORTED_IMAGE: 400,
  IMAGE_TOO_LARGE: 413,
  OUTPUT_TOO_LARGE: 413,
};

router.post('/', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const startedAt = performance.now();
  const input: Buffer = request.body;
  const log = (outcome: ImageFacts & { status: number; code?: string }) =>
    logShrink(request.requestId, input.length, startedAt, outcome);
  const options = shrinkOptionsSchema.safeParse(request.query);
  if (!options.success) {
    const code = 'INVALID_REQUEST';
    response
      .status(400)
      .json({ code, message: invalidRequestMessage(options.error.issues, 'query') });
    log({ status: 400, code });
    return;
  }
  try {
    const { image, facts } = await shrinkImage(input, options.data);
    response.type(`image/${facts.formatOut}`).send(image);
    log({ ...facts, status: 200 });
  } catch (error) {
    if (!(error instanceof ShrinkError)) {
      log({ status: 500, code: 'INTERNAL_ERROR' });
      throw error;
    }
    const { code, message, facts } = error;
    const status = errorStatus[code];
    response.status(status).json({ code, message });
    log({ ...facts, status, code });
  }
});

function logShrink(requestId: string, bytesIn: number, startedAt: number, outcome: object) {
  process.stdout.write(
    `${JSON.stringify({
      level: 'info',
      event: 'image_shrink',
      requestId,
      bytesIn,
      durationMs: Math.round(performance.now() - startedAt),
      ...outcome,
    })}\n`,
  );
}

export default router;
