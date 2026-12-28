/*
 * The texts of parser errors repeat parts of the document, so only the line is passed on.
 * YAML aliases can make a value that contains itself or grows without end. No text within the
 * document limit can have more values than characters, so that number stops both.
 * The library compares every key of a map with every other key, which takes minutes for a large
 * map. Keys are compared here as text, because JSON has one property for 200 and "200".
 */
import { parse, type ParseError } from 'jsonc-parser';
import { isMap, isScalar, parseDocument, visit, type Document, type YAMLMap } from 'yaml';
import { limits } from '#/schema.ts';

export type Parsed = { value: unknown } | { line: number };

export function parseJson(source: string): Parsed {
  const text = source.replace(/^\uFEFF/, '');
  try {
    return { value: JSON.parse(text) };
  } catch {
    const errors: ParseError[] = [];
    parse(text, errors, { disallowComments: true });
    return { line: lineAt(text, errors[0]?.offset ?? 0) };
  }
}

export function parseYaml(text: string): Parsed {
  const document = parseDocument(text, {
    logLevel: 'error',
    resolveKnownTags: false,
    uniqueKeys: false,
  });
  if (document.errors.some(({ code }) => code === 'RESOURCE_EXHAUSTION')) {
    throw new Error('The document is nested too deeply.');
  }
  const [error] = document.errors;
  if (error) return { line: error.linePos?.[0].line ?? 1 };
  const offset = mistakeOffset(document);
  if (offset !== undefined) return { line: lineAt(text, offset) };
  const value: unknown = document.toJS({ maxAliasCount: -1 });
  assertFinite(value);
  return { value };
}

function lineAt(text: string, offset: number): number {
  return text.slice(0, offset).split('\n').length;
}

function mistakeOffset(document: Document): number | undefined {
  const anchors = new Set<string>();
  let offset: number | undefined;
  visit(document, {
    Alias(_key, node) {
      if (anchors.has(node.source)) return undefined;
      offset = node.range?.[0] ?? 0;
      return visit.BREAK;
    },
    Value(_key, node) {
      if (node.anchor) anchors.add(node.anchor);
      if (isMap(node)) offset = repeatedKeyOffset(node);
      return offset === undefined ? undefined : visit.BREAK;
    },
  });
  return offset;
}

function repeatedKeyOffset(map: YAMLMap): number | undefined {
  const names = new Set<string>();
  for (const { key } of map.items) {
    if (!isScalar(key)) continue;
    const name = String(key.value ?? '');
    if (names.has(name)) return key.range?.[0] ?? 0;
    names.add(name);
  }
  return undefined;
}

function assertFinite(root: unknown) {
  const open = [root];
  for (let count = 0; open.length > 0; count += 1) {
    if (count > limits.document) throw new Error('The aliases make the document too large.');
    const value = open.pop();
    if (typeof value === 'object' && value !== null) {
      for (const item of Object.values(value)) open.push(item);
    }
  }
}
