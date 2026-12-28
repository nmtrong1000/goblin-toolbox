/*
 * Each path is copied before the next one is merged. Many paths can share one large item, and the
 * size check in the copier must stop them after the first few. It does not see fields that another
 * item replaces, so the fields to merge have their own limit.
 */
import { createCopier } from '#/copier.ts';
import type { OpenApiDocument } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { isMethod, listOperations, type Operation } from '#/operations.ts';
import { mergePathItem, pathItemParts } from '#/pathItems.ts';
import { createResolver } from '#/resolver.ts';
import type { OperationSelector } from '#/schema.ts';
import { entriesOf, getOwn, isObject, type JsonObject } from '#/values.ts';

const maxMergedFields = 500_000;
const keptFields = ['openapi', 'info', 'servers', 'security', 'jsonSchemaDialect'];

export function sliceDocument(
  document: OpenApiDocument,
  selectors: readonly OperationSelector[],
): OpenApiDocument {
  const operations = chooseOperations(document, selectors);
  const methods = new Map<string, Set<string>>();
  for (const { path, method } of operations) {
    methods.set(path, (methods.get(path) ?? new Set()).add(method));
  }
  const isChosen = (path: string, field: string) =>
    !isMethod(field) || methods.get(path)?.has(field) === true;

  const copier = createCopier(document, ([root, path, field]) => {
    if (root !== 'paths') return keptFields.includes(root);
    if (path === undefined) return true;
    return methods.has(path) && (field === undefined || isChosen(path, field));
  });

  const resolve = createResolver(document);
  let mergedFields = 0;
  const paths = entriesOf(document.paths).flatMap(([path, item]) => {
    if (!methods.has(path) || !isObject(item)) return [];
    const parts = pathItemParts(item, resolve);
    for (const part of parts) mergedFields += Object.keys(part).length;
    if (mergedFields > maxMergedFields) {
      throw new SlicerError(
        'OUTPUT_TOO_LARGE',
        `The chosen paths have more than ${maxMergedFields} fields.`,
      );
    }
    const fields = mergePathItem(parts);
    const chosen = Object.fromEntries(fields.filter(([field]) => isChosen(path, field)));
    return [[path, copier.copy(chosen, 2, path)]];
  });
  const tags = usedTags(document, operations);

  const slice: JsonObject = {
    ...copier.copyFields(
      Object.fromEntries([
        ...Object.entries(document).filter(([field]) => keptFields.includes(field)),
        ...(tags.length > 0 ? [['tags', tags]] : []),
      ]),
      0,
    ),
    paths: Object.fromEntries(paths),
  };
  const components = copier.copyKeptComponents();
  if (Object.keys(components).length > 0) slice.components = components;

  return Object.fromEntries(
    Object.keys(document)
      .filter((field) => Object.hasOwn(slice, field))
      .map((field) => [field, slice[field]]),
  );
}

function chooseOperations(
  document: OpenApiDocument,
  selectors: readonly OperationSelector[],
): Operation[] {
  const operations = listOperations(document);
  return selectors.map((selector, index) => {
    const found = operations.find((operation) =>
      'operationId' in selector
        ? operation.operationId === selector.operationId
        : operation.method === selector.method && operation.path === selector.path,
    );
    if (!found) {
      throw new SlicerError(
        'OPERATION_NOT_FOUND',
        `operations[${index}] is not an operation of the document.`,
      );
    }
    return found;
  });
}

function usedTags(document: OpenApiDocument, operations: readonly Operation[]): unknown[] {
  const lists = new Set(operations.map(({ tags = [] }) => tags));
  const used = new Set<unknown>([...lists].flat());
  const tags = getOwn(document, 'tags');
  return Array.isArray(tags) ? tags.filter((tag) => used.has(getOwn(tag, 'name'))) : [];
}
