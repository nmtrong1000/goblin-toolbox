import { MIMEType } from 'node:util';
import { Router } from 'express';
import {
  documentContentTypes,
  type DocumentKind,
} from '@goblin/tool-document-to-markdown-shared/document';
import { ConvertError, convertDocument, type ConvertErrorCode } from '#/services/convert.ts';

const router: Router = Router();

const errorStatus: Record<ConvertErrorCode, number> = {
  INVALID_DOCUMENT: 400,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_TYPE: 415,
  NO_TEXT_FOUND: 422,
  CONVERT_TIMEOUT: 504,
};

const kinds = new Map<string, DocumentKind>([
  [documentContentTypes.pdf, 'pdf'],
  [documentContentTypes.docx, 'docx'],
  [documentContentTypes.html, 'html'],
]);

router.post('/', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const startedAt = performance.now();
  const { kind, charset } = readContentType(request.get('content-type'));
  const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
  const log = (status: number, outputBytes: number, code?: string) =>
    process.stdout.write(
      `${JSON.stringify({
        level: 'info',
        event: 'document_to_markdown_convert',
        requestId: request.requestId,
        kind,
        inputBytes: body.length,
        outputBytes,
        durationMs: Math.round(performance.now() - startedAt),
        status,
        code,
      })}\n`,
    );
  const client = new AbortController();
  response.once('close', () => client.abort());
  try {
    const markdown = await convertDocument({ kind, body, charset, signal: client.signal });
    response.type('text/markdown').send(markdown);
    log(200, Buffer.byteLength(markdown));
  } catch (error) {
    if (client.signal.aborted) {
      log(499, 0, 'CLIENT_CLOSED');
      return;
    }
    if (!(error instanceof ConvertError)) {
      log(500, 0, 'INTERNAL_ERROR');
      throw error;
    }
    const status = errorStatus[error.code];
    response.status(status).json({ code: error.code, message: error.message });
    log(status, 0, error.code);
  }
});

function readContentType(header = '') {
  try {
    const type = new MIMEType(header);
    return { kind: kinds.get(type.essence), charset: type.params.get('charset') };
  } catch {
    return { kind: undefined, charset: null };
  }
}

export default router;
