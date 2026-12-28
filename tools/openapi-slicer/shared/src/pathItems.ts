import { SlicerError } from '#/errors.ts';
import type { Resolver } from '#/resolver.ts';
import { getOwn, isObject, type JsonObject } from '#/values.ts';

const maxReferences = 10;

export function pathItemParts(item: JsonObject, resolve: Resolver): JsonObject[] {
  const parts = [item];
  for (;;) {
    const reference = getOwn(parts[0], '$ref');
    const target = typeof reference === 'string' ? resolve(reference) : undefined;
    if (!isObject(target)) return parts;
    if (parts.length > maxReferences) {
      throw new SlicerError(
        'INVALID_SPEC',
        `References between path items form a loop, or more than ${maxReferences} follow each other.`,
      );
    }
    parts.unshift(target);
  }
}

export function mergePathItem(parts: readonly JsonObject[]): [string, unknown][] {
  const [first, ...rest] = parts.map((part) => Object.entries(part));
  const own = rest.flat().filter(([key]) => key !== '$ref');
  return own.length === 0 ? first : [...new Map([...first, ...own])];
}
