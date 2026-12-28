/*
 * The shared error handler logs the message of an unexpected error. That message can quote the
 * document, so only the name of the error is passed on.
 */
import { Router, type RequestHandler } from 'express';
import { invalidRequestMessage } from '@goblin/server-kit';
import { SlicerError, type SlicerErrorCode } from '@goblin/tool-openapi-slicer-shared/errors';
import { listRequestSchema, sliceRequestSchema } from '@goblin/tool-openapi-slicer-shared/schema';
import { listSpec, sliceSpec, type Metadata, type Output } from '#/services/slicer.ts';

type Schema<Body> = {
  safeParse(
    body: unknown,
  ):
    | { success: true; data: Body }
    | { success: false; error: { issues: Parameters<typeof invalidRequestMessage>[0] } };
};

const router: Router = Router();

const errorStatus: Record<SlicerErrorCode, number> = {
  INVALID_SPEC: 400,
  OPERATION_NOT_FOUND: 400,
  OUTPUT_TOO_LARGE: 413,
};

router.post('/list', answerWith('openapi_slicer_list', listRequestSchema, listSpec));
router.post('/slice', answerWith('openapi_slicer_slice', sliceRequestSchema, sliceSpec));

function answerWith<Body>(
  event: string,
  schema: Schema<Body>,
  run: (body: Body, metadata: Metadata) => Output,
): RequestHandler {
  return (request, response) => {
    const startedAt = performance.now();
    const metadata: Metadata = {};
    response.setHeader('Cache-Control', 'no-store');

    function log(outcome: string, status: number) {
      process.stdout.write(
        `${JSON.stringify({
          level: 'info',
          event,
          requestId: request.requestId,
          outcome,
          status,
          ...metadata,
          durationMs: Math.round(performance.now() - startedAt),
        })}\n`,
      );
    }

    function sendError(code: string, status: number, message: string) {
      response.status(status).json({ code, message });
      log(code, status);
    }

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      sendError('INVALID_REQUEST', 400, invalidRequestMessage(parsed.error.issues));
      return;
    }
    let output: Output;
    try {
      output = run(parsed.data, metadata);
    } catch (error) {
      if (error instanceof SlicerError) {
        sendError(error.code, errorStatus[error.code], error.message);
        return;
      }
      log('INTERNAL_ERROR', 500);
      throw new Error(`Unexpected ${error instanceof Error ? error.name : 'error'}`);
    }
    response.type(output.contentType).send(output.text);
    log('ok', 200);
  };
}

export default router;
