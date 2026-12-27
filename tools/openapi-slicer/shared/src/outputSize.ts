/*
 * A small input can stand for an endless output: YAML aliases and copied references multiply. So
 * the size is added up while the output is built, before any text exists. The sum is never more
 * than the real size in YAML or JSON (a string has at least one byte per character). One exception:
 * a field that a field beside a `$ref` replaces is counted too, because copying it takes time.
 */
import { SlicerError } from '#/errors.ts';
import { limits } from '#/limits.ts';
import { isObject } from '#/values.ts';

export const maxDepth = 200;

export function createOutputSize() {
  let total = 0;

  function add(bytes: number) {
    total += bytes;
    if (total > limits.outputBytes) {
      throw new SlicerError(
        'OUTPUT_TOO_LARGE',
        `The output is over the limit of ${limits.outputBytes} bytes.`,
      );
    }
  }

  function addNode(depth: number, key: string | undefined, value: unknown) {
    if (depth > maxDepth) {
      throw new SlicerError(
        'INVALID_SPEC',
        `The document is nested more than ${maxDepth} levels deep.`,
      );
    }
    const filled = isFilled(value);
    if (key === undefined && filled) return;
    const keyLength = key === undefined ? 1 : key.length;
    const valueLength = typeof value === 'string' ? value.length : Number(!filled);
    add(2 * (depth - 1) + keyLength + valueLength + 2);
  }

  return { add, addNode };
}

export function isFilled(value: unknown): value is object {
  if (Array.isArray(value)) return value.length > 0;
  return isObject(value) && Object.keys(value).length > 0;
}
