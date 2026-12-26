import { Router, type Response } from 'express';
import { invalidRequestMessage } from '@goblin/server-kit';
import { MockDataError, type MockDataErrorCode } from '@goblin/tool-mock-data-shared/errors';
import { mockDataRequestSchema } from '@goblin/tool-mock-data-shared/schema';
import { generateFile, type GeneratedFile } from '#/services/generate.ts';

const router: Router = Router();

const errorStatus: Record<MockDataErrorCode, number> = {
  INVALID_REQUEST: 400,
  INVALID_SCHEMA: 422,
  TOO_MANY_CELLS: 413,
  UNIQUE_EXHAUSTED: 422,
  OUTPUT_TOO_LARGE: 413,
};

router.post('/', (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const startedAt = performance.now();
  const parsed = mockDataRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response
      .status(400)
      .json({ code: 'INVALID_REQUEST', message: invalidRequestMessage(parsed.error.issues) });
    return;
  }
  let file: GeneratedFile;
  try {
    file = generateFile(parsed.data);
  } catch (error) {
    sendError(response, error);
    return;
  }
  const body =
    typeof file.body === 'string' ? Buffer.from(file.body, 'utf8') : Buffer.from(file.body);
  response
    .status(200)
    .type(file.contentType)
    .setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
  response.send(body);
  logGenerate(request.requestId ?? '', parsed.data.output.format, file, body.length, startedAt);
});

function sendError(response: Response, error: unknown) {
  if (!(error instanceof MockDataError)) throw error;
  response.status(errorStatus[error.code]).json({ code: error.code, message: error.message });
}

function logGenerate(
  requestId: string,
  format: string,
  file: GeneratedFile,
  bytes: number,
  startedAt: number,
) {
  process.stdout.write(
    `${JSON.stringify({
      level: 'info',
      event: 'mock_data_generate',
      requestId,
      format,
      rows: file.rows,
      cells: file.cells,
      bytes,
      durationMs: Math.round(performance.now() - startedAt),
      status: 200,
    })}\n`,
  );
}

export default router;
