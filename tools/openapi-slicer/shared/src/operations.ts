/*
 * YAML aliases let thousands of paths share one large object, so everything that reads a whole
 * path item or tag list is remembered per object. Without that, listing takes quadratic time.
 */
import type { OpenApiDocument } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { utf8Length } from '#/limits.ts';
import { createOutputSize } from '#/outputSize.ts';
import { pathItemParts } from '#/pathItems.ts';
import { createResolver } from '#/resolver.ts';
import { methods, type HttpMethod } from '#/schema.ts';
import { getOwn, isObject, memoize, type JsonObject } from '#/values.ts';

const maxOperations = 10_000;

export type Operation = {
  method: HttpMethod;
  path: string;
  operationId?: string;
  summary?: string;
  tags?: string[];
};

export function isMethod(key: string): key is HttpMethod {
  return methods.some((method) => method === key);
}

export function listOperations(document: OpenApiDocument): Operation[] {
  const resolve = createResolver(document);
  const methodsOf = memoize((item: JsonObject) => Object.keys(item).filter(isMethod));
  const tagsOf = memoize((tags: unknown) =>
    Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : undefined,
  );

  const paths = getOwn(document, 'paths');
  if (!isObject(paths)) return [];
  let count = 0;
  return Object.entries(paths).flatMap(([path, item]) => {
    if (path.startsWith('x-') || !isObject(item)) return [];
    const found = new Map<HttpMethod, unknown>();
    for (const part of pathItemParts(item, resolve)) {
      for (const method of methodsOf(part)) found.set(method, part[method]);
    }
    count += found.size;
    if (count > maxOperations) {
      throw new SlicerError(
        'INVALID_SPEC',
        `The document has more than ${maxOperations} operations.`,
      );
    }
    return [...found].flatMap(([method, operation]) => {
      if (!isObject(operation)) return [];
      const operationId = getOwn(operation, 'operationId');
      const summary = getOwn(operation, 'summary');
      const tags = tagsOf(getOwn(operation, 'tags'));
      return {
        method,
        path,
        ...(typeof operationId === 'string' && { operationId }),
        ...(typeof summary === 'string' && { summary }),
        ...(tags && { tags }),
      };
    });
  });
}

export function formatOperationList(operations: readonly Operation[]): string {
  const size = createOutputSize();
  return operations
    .map(({ method, path, operationId = '', summary = '' }) => {
      const columns = [method.toUpperCase(), path, operationId, summary].map((column) =>
        column.replace(/\r\n|[\p{Cc}\u2028\u2029]/gu, ' '),
      );
      const line = `${columns.join('\t').trimEnd()}\n`;
      size.add(utf8Length(line));
      return line;
    })
    .join('');
}
