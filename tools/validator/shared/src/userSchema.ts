/*
 * The library reads every object in a schema as a schema, also examples and unknown keywords.
 * So it gets a copy that has only the keywords of the draft. A $ref may still point into an
 * unknown keyword: that part is then checked and added on its own.
 * In draft 07 everything next to $ref is ignored, but the library still reads an $id there.
 * The library looks a format up by name on an object with a prototype, so an unknown name such
 * as "constructor" must not reach it.
 */
import {
  dereference,
  format,
  ignoredKeyword,
  schemaArrayKeyword,
  schemaMapKeyword,
} from '@cfworker/json-schema';
import { ValidatorError } from '#/errors.ts';
import { findErrors, singleError, unreadable, type CheckError } from '#/findings.ts';
import { child, escapeKey, isObject, pointerKeys } from '#/json.ts';
import draft07 from '#/metaSchemas/draft07.ts';
import draft202012 from '#/metaSchemas/draft202012.ts';
import { parseJson } from '#/parse.ts';
import { englishRules } from '#/rules.ts';
import { createSource, draft07Source, draft202012Source, isSchema, type Source } from '#/source.ts';

type Draft = { pattern: RegExp; meta: Source; keywords: Set<string> };
type Part = { original: Record<string, unknown>; place: string };

const drafts: Draft[] = [
  {
    pattern: /^https?:\/\/json-schema\.org\/draft\/2020-12\/schema#?$/,
    meta: draft202012Source,
    keywords: keywordsOf(draft202012),
  },
  {
    pattern: /^https?:\/\/json-schema\.org\/draft-07\/schema#?$/,
    meta: draft07Source,
    keywords: keywordsOf([draft07]),
  },
];

export function readSchema(text: string): Source {
  const parsed = parseJson(text);
  if ('line' in parsed) throw invalidSchema(unreadable(parsed.line, englishRules).errors[0]);
  const $schema = child(parsed.value, '$schema');
  const draft =
    $schema === undefined
      ? drafts[0]
      : drafts.find(({ pattern }) => typeof $schema === 'string' && pattern.test($schema));
  if (!draft) {
    const { errors } = singleError('/$schema', 'enum', 'draft 2020-12, draft-07', englishRules);
    throw invalidSchema(errors[0]);
  }
  try {
    return createUserSource(parsed.value, draft);
  } catch (error) {
    if (error instanceof ValidatorError || error instanceof RangeError) throw error;
    throw new ValidatorError(
      'INVALID_SCHEMA',
      'The schema is not valid. An $id or a $ref in it cannot be used, or an $id is used twice.',
    );
  }
}

function createUserSource(schema: unknown, { meta, keywords }: Draft): Source {
  const copies = new Map<unknown, unknown>();
  const parts = new Map<unknown, Part>();
  assertValid(schema, '');
  const source = createSource([copyOf(schema, '')], meta.draft);
  for (const [copy, { place }] of parts) {
    for (const [keyword, uriKey] of [
      ['$ref', '__absolute_ref__'],
      ['$dynamicRef', '__absolute_dynamic_ref__'],
    ]) {
      if (child(copy, keyword) !== undefined && !hasTarget(child(copy, uriKey))) {
        throw invalidSchema(singleError(`${place}/${keyword}`, '$ref', '', englishRules).errors[0]);
      }
    }
  }
  return source;

  function assertValid(part: unknown, place: string) {
    const [error] = findErrors(part, meta, englishRules, 1).errors;
    if (error) throw invalidSchema({ ...error, path: `${place}${error.path}` });
  }

  function copyOf(part: unknown, place: string): unknown {
    if (!isObject(part)) return part;
    const known = copies.get(part);
    if (known) return known;
    const copy = Object.fromEntries(
      Object.entries(part)
        .filter(([keyword, value]) => isUsed(part, keyword, value))
        .map(([keyword, value]) => [keyword, copyOfValue(keyword, value, `${place}/${keyword}`)]),
    );
    copies.set(part, copy);
    parts.set(copy, { original: part, place });
    return copy;
  }

  function isUsed(part: Record<string, unknown>, keyword: string, value: unknown): boolean {
    if (keyword === 'format') return typeof value === 'string' && Object.hasOwn(format, value);
    if (keyword === '$id' && meta.draft === '7') return part.$ref === undefined;
    return keywords.has(keyword);
  }

  function copyOfValue(keyword: string, value: unknown, place: string): unknown {
    if (ignoredKeyword[keyword]) return value;
    if (Array.isArray(value)) {
      return schemaArrayKeyword[keyword]
        ? value.map((item, index) => copyOf(item, `${place}/${index}`))
        : value;
    }
    if (!isObject(value) || !schemaMapKeyword[keyword]) return copyOf(value, place);
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [
        name,
        copyOf(item, `${place}/${escapeKey(name)}`),
      ]),
    );
  }

  function hasTarget(uri: unknown): boolean {
    if (typeof uri !== 'string') return false;
    if (source.lookup[uri] !== undefined) return true;
    const [resource, pointer] = uri.split('#');
    const home = parts.get(source.lookup[resource]);
    if (!home || !pointer?.startsWith('/')) return false;
    const target = pointerKeys(pointer).reduce(child, home.original);
    if (!isSchema(target)) return false;
    const place = `${home.place}${decodeURIComponent(pointer)}`;
    assertValid(target, place);
    const copy = copyOf(target, place);
    if (!isSchema(copy)) return false;
    dereference(copy, source.lookup, new URL(resource), pointer);
    return true;
  }
}

function keywordsOf(documents: readonly unknown[]): Set<string> {
  return new Set(documents.flatMap((document) => Object.keys(child(document, 'properties') ?? {})));
}

function invalidSchema({ path, message }: CheckError): ValidatorError {
  return new ValidatorError(
    'INVALID_SCHEMA',
    `The schema is not valid. ${path && `${path}: `}${message}`,
  );
}
