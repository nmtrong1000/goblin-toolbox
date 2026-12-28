import { parseSpec, type OpenApiDocument } from '@goblin/tool-openapi-slicer-shared/document';
import { SlicerError, type SlicerErrorCode } from '@goblin/tool-openapi-slicer-shared/errors';
import { limits, utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import { listOperations, type Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';

export type SpecErrorCode = SlicerErrorCode | 'SPEC_TOO_LONG';

export type Spec =
  | { status: 'empty' }
  | { status: 'error'; code: SpecErrorCode }
  | {
      status: 'ready';
      document: OpenApiDocument;
      format: SpecFormat;
      operations: Operation[];
      bytes: number;
    };

export function readSpec(text: string): Spec {
  if (text.length > limits.specLength) return { status: 'error', code: 'SPEC_TOO_LONG' };
  if (!text.trim()) return { status: 'empty' };
  try {
    const { document, format } = parseSpec(text);
    const operations = listOperations(document);
    return { status: 'ready', document, format, operations, bytes: utf8Length(text) };
  } catch (error) {
    if (!(error instanceof SlicerError)) throw error;
    return { status: 'error', code: error.code };
  }
}
