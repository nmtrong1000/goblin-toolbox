/*
 * The metadata is filled in step by step, so that a request that fails is logged with what was
 * known by then. It holds only numbers and the format, never text from the document.
 */
import {
  formatDocument,
  parseSpec,
  type OpenApiDocument,
} from '@goblin/tool-openapi-slicer-shared/document';
import { utf8Length } from '@goblin/tool-openapi-slicer-shared/limits';
import {
  formatOperationList,
  listOperations,
  type Operation,
} from '@goblin/tool-openapi-slicer-shared/operations';
import type {
  ListRequest,
  SliceRequest,
  SpecFormat,
} from '@goblin/tool-openapi-slicer-shared/schema';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';

export type Metadata = {
  inputBytes?: number;
  operations?: number;
  chosen?: number;
  outputBytes?: number;
  format?: SpecFormat;
};

export type Output = { text: string; contentType: string };

export function listSpec({ spec }: ListRequest, metadata: Metadata): Output {
  const { operations } = readSpec(spec, metadata);
  const text = formatOperationList(operations);
  metadata.outputBytes = utf8Length(text);
  return { text, contentType: 'text/plain' };
}

export function sliceSpec({ spec, operations, output }: SliceRequest, metadata: Metadata): Output {
  metadata.chosen = operations.length;
  const { document, format } = readSpec(spec, metadata, output);
  const text = formatDocument(sliceDocument(document, operations), format);
  metadata.outputBytes = utf8Length(text);
  return { text, contentType: `application/${format}` };
}

function readSpec(
  spec: string,
  metadata: Metadata,
  output?: SpecFormat,
): { document: OpenApiDocument; format: SpecFormat; operations: Operation[] } {
  metadata.inputBytes = utf8Length(spec);
  const { document, format: inputFormat } = parseSpec(spec);
  const format = output ?? inputFormat;
  metadata.format = format;
  const operations = listOperations(document);
  metadata.operations = operations.length;
  return { document, format, operations };
}
