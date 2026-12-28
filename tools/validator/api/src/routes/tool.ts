import { Router } from 'express';
import { invalidRequestMessage } from '@goblin/server-kit';
import { ValidatorError, type ValidatorErrorCode } from '@goblin/tool-validator-shared/errors';
import { checkRequestSchema, type CheckRequest } from '@goblin/tool-validator-shared/schema';
import { checkWithLimits } from '#/services/check.ts';

const router: Router = Router();

const errorStatus: Record<ValidatorErrorCode, number> = {
  INVALID_SCHEMA: 400,
  CHECK_FAILED: 422,
  BUSY: 503,
};

router.post('/', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const startedAt = performance.now();
  const parsed = checkRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response
      .status(400)
      .json({ code: 'INVALID_REQUEST', message: invalidRequestMessage(parsed.error.issues) });
    return;
  }
  let errorCount: number | undefined;
  try {
    const result = await checkWithLimits(parsed.data);
    errorCount = result.errorCount;
    response.json(result);
  } catch (error) {
    if (!(error instanceof ValidatorError)) throw error;
    response.status(errorStatus[error.code]).json({ code: error.code, message: error.message });
  }
  logCheck(request.requestId, parsed.data, errorCount, response.statusCode, startedAt);
});

function logCheck(
  requestId: string,
  request: CheckRequest,
  errorCount: number | undefined,
  status: number,
  startedAt: number,
) {
  process.stdout.write(
    `${JSON.stringify({
      level: 'info',
      event: 'validator_check',
      requestId,
      kind: request.kind,
      documentCharacters: request.document.length,
      schemaCharacters: request.kind === 'json-schema' ? request.schema.length : 0,
      errorCount,
      durationMs: Math.round(performance.now() - startedAt),
      status,
    })}\n`,
  );
}

export default router;
