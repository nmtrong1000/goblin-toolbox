import type { OpenApiDocument } from '#/document.ts';
import { getOwn, memoize } from '#/values.ts';

export type Resolver = ReturnType<typeof createResolver>;

export function parsePointer(reference: string): string[] | undefined {
  if (!reference.startsWith('#/')) return undefined;
  return decodeFragment(reference)
    .slice(1)
    .split('/')
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
}

export function decodeFragment(reference: string): string {
  const fragment = reference.slice(1);
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

export function createResolver(document: OpenApiDocument) {
  return memoize((reference: string): unknown => {
    const segments = parsePointer(reference);
    return segments?.reduce<unknown>(step, document);
  });
}

function step(value: unknown, segment: string): unknown {
  if (!Array.isArray(value)) return getOwn(value, segment);
  return /^(0|[1-9]\d*)$/.test(segment) ? value[Number(segment)] : undefined;
}
