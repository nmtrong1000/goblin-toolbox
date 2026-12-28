import { formatDocument, type OpenApiDocument } from '@goblin/tool-openapi-slicer-shared/document';
import { SlicerError, type SlicerErrorCode } from '@goblin/tool-openapi-slicer-shared/errors';
import { utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';
import type { SpecFormat } from '@goblin/tool-openapi-slicer-shared/schema';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';

export type Slice =
  | { status: 'empty' }
  | { status: 'error'; code: SlicerErrorCode }
  | { status: 'ready'; text: string; bytes: number };

export function buildSlice(
  document: OpenApiDocument,
  selected: readonly Operation[],
  format: SpecFormat,
): Slice {
  if (selected.length === 0) return { status: 'empty' };
  try {
    const selectors = selected.map(({ method, path }) => ({ method, path }));
    const text = formatDocument(sliceDocument(document, selectors), format);
    return { status: 'ready', text, bytes: utf8Length(text) };
  } catch (error) {
    if (!(error instanceof SlicerError)) throw error;
    return { status: 'error', code: error.code };
  }
}
