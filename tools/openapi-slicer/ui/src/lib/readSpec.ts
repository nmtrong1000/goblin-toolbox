import { parseSpec, type OpenApiDocument } from '@goblin/tool-openapi-slicer-shared/document';
import { SlicerError } from '@goblin/tool-openapi-slicer-shared/errors';
import { limits, utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import { listOperations, type Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import type { ErrorDetail } from '@goblin/tool-openapi-slicer-shared/errorMessages';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';

export type Spec =
  | { status: 'empty' }
  | { status: 'error'; detail: ErrorDetail }
  | {
      status: 'ready';
      document: OpenApiDocument;
      format: SpecFormat;
      operations: Operation[];
      bytes: number;
    };

export const tooLong: ErrorDetail = { kind: 'TOO_LONG', limit: limits.specLength };

export function readSpec(text: string): Spec {
  if (text.length > limits.specLength) return { status: 'error', detail: tooLong };
  if (!text.trim()) return { status: 'empty' };
  try {
    const { document, format } = parseSpec(text);
    const operations = listOperations(document);
    return { status: 'ready', document, format, operations, bytes: utf8Length(text) };
  } catch (error) {
    if (!(error instanceof SlicerError && error.detail)) throw error;
    return { status: 'error', detail: error.detail };
  }
}
