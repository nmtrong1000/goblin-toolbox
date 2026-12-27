import type { Operation } from '@goblin/tool-openapi-slicer-shared/operations';

export function operationKey({ method, path }: Operation) {
  return `${method} ${path}`;
}

export function filterOperations(operations: readonly Operation[], query: string) {
  const wanted = query.trim().toLowerCase();
  return operations.filter(({ method, path, operationId = '', summary = '' }) =>
    [method, path, operationId, summary].some((field) => field.toLowerCase().includes(wanted)),
  );
}
