import {
  documentContentTypes,
  maxDocumentBytes,
  type DocumentKind,
} from '@goblin/tool-document-to-markdown-shared/document';
import { runConversion, type ConversionFailure } from '#/integrations/conversion.ts';

export type ConvertErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'INVALID_DOCUMENT'
  | 'NO_TEXT_FOUND'
  | 'PAYLOAD_TOO_LARGE'
  | 'CONVERT_TIMEOUT';

export class ConvertError extends Error {
  readonly code: ConvertErrorCode;

  constructor(code: ConvertErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const failures: Record<ConversionFailure, [ConvertErrorCode, string]> = {
  invalid: ['INVALID_DOCUMENT', 'The document is broken or protected by a password.'],
  timeout: ['CONVERT_TIMEOUT', 'The conversion took too long.'],
  outOfMemory: ['PAYLOAD_TOO_LARGE', 'The document is too large when unpacked.'],
};

export async function convertDocument({
  kind,
  body,
  charset,
  signal,
}: {
  kind: DocumentKind | undefined;
  body: Uint8Array;
  charset: string | null;
  signal?: AbortSignal;
}) {
  if (!kind) {
    const types = Object.values(documentContentTypes).join(', ');
    throw new ConvertError('UNSUPPORTED_TYPE', `The content-type must be one of: ${types}.`);
  }
  if (body.length === 0) throw new ConvertError('INVALID_DOCUMENT', 'The request body is empty.');
  const outcome = await runConversion({ kind, body, charset }, { signal });
  if ('failure' in outcome) throw new ConvertError(...failures[outcome.failure]);
  if (!outcome.markdown.trim()) {
    throw new ConvertError('NO_TEXT_FOUND', 'The document has no text that can be read.');
  }
  if (Buffer.byteLength(outcome.markdown) > maxDocumentBytes) {
    throw new ConvertError('PAYLOAD_TOO_LARGE', 'The Markdown is too large to send.');
  }
  return outcome.markdown;
}
