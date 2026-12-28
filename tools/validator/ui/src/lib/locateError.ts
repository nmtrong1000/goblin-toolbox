/*
 * The offset counts in the editor's text, where every line break is one character. The choice of
 * JSON or YAML must stay the same as in the check, or a path is searched in the wrong syntax.
 * The unique key check of the YAML library takes many seconds for a large map. It is off, because
 * the engine already reports repeated keys.
 * The parsers run out of stack on a deep document that the check can still read. The start of the
 * text is used then.
 */
import type { CheckError } from '@goblin/tool-validator-shared/check';
import type { CheckRequest } from '@goblin/tool-validator-shared/schema';
import { findNodeAtLocation, parseTree } from 'jsonc-parser';
import { isAlias, isMap, isScalar, isSeq, parseDocument } from 'yaml';

type Target = Pick<CheckError, 'path' | 'rule' | 'line'>;

export function locateError(source: string, kind: CheckRequest['kind'], error: Target): number {
  const text = source.replace(/\r\n?/g, '\n');
  if (error.rule === 'parse') return lineStart(text, error.line ?? 1);
  const keys = error.path
    .split('/')
    .slice(1)
    .map((key) => key.replaceAll('~1', '/').replaceAll('~0', '~'));
  const isYaml = kind === 'openapi' && !text.trimStart().startsWith('{');
  try {
    return isYaml ? yamlOffset(text, keys) : jsonOffset(text, keys);
  } catch (failure) {
    if (failure instanceof RangeError) return 0;
    throw failure;
  }
}

function lineStart(text: string, line: number): number {
  return text
    .split('\n')
    .slice(0, line - 1)
    .reduce((offset, row) => offset + row.length + 1, 0);
}

function jsonOffset(text: string, keys: string[]): number {
  let node = parseTree(text);
  let offset = 0;
  for (const key of keys) {
    if (!node) break;
    node = findNodeAtLocation(node, [node.type === 'array' ? Number(key) : key]);
    if (!node) break;
    offset = node.parent?.type === 'property' ? node.parent.offset : node.offset;
  }
  return offset;
}

function yamlOffset(text: string, keys: string[]): number {
  const document = parseDocument(text, { logLevel: 'error', uniqueKeys: false });
  let node: unknown = document.contents;
  let offset = 0;
  for (const key of keys) {
    const parent = isAlias(node) ? node.resolve(document) : node;
    if (isMap(parent)) {
      const pair = parent.items.find(
        (item) => String(isScalar(item.key) ? item.key.value : item.key) === key,
      );
      if (!pair || !isScalar(pair.key)) break;
      offset = pair.key.range?.[0] ?? offset;
      node = pair.value;
    } else if (isSeq(parent)) {
      node = parent.items[Number(key)];
      if (!isScalar(node) && !isMap(node) && !isSeq(node) && !isAlias(node)) break;
      offset = node.range?.[0] ?? offset;
    } else {
      break;
    }
  }
  return offset;
}
