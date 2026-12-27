/*
 * The official documents use "$dynamicRef": "#meta" to let a dialect replace the rules for
 * schemas. It is bound to one fixed target here, so a schema of the user cannot change it.
 * For OpenAPI 3.1 the target is the dialect, not the official "schema-base", which does not allow
 * a schema object to name its own "$schema".
 * OpenAPI 3.0 writes "this object or a Reference" as oneOf. As a condition, an error is found at
 * the wrong part itself and not at the whole object.
 * In JSON Schema the format of a $ref is only a note. Schemas made by other programs often have names
 * such as "List<String>" in it, so "uri-reference" is not checked there.
 * The library reads "dependencies" as one schema, so a property with a name such as "id" or
 * "default" breaks it. Its own table of keywords is corrected here.
 */
import {
  dereference,
  schemaMapKeyword,
  type Schema,
  type SchemaDraft,
} from '@cfworker/json-schema';
import { child, isObject } from '#/json.ts';
import draft07 from '#/metaSchemas/draft07.ts';
import draft202012 from '#/metaSchemas/draft202012.ts';
import openapi30 from '#/metaSchemas/openapi30.ts';
import openapi31 from '#/metaSchemas/openapi31.ts';

export type Source = {
  root: Schema | boolean;
  lookup: Record<string, Schema | boolean>;
  draft: SchemaDraft;
};

type Change = (part: Record<string, unknown>) => Record<string, unknown>;

schemaMapKeyword.dependencies = true;

const baseUri = new URL('https://schema.invalid/');
const reference = { $ref: '#/definitions/Reference' };
const [, openapi31Schema, openapi31Dialect, openapi31Meta] = openapi31;

export const draft07Source = createSource(changed([draft07], withoutReferenceFormat), '7');
export const draft202012Source = createSource(
  changed(
    changed(draft202012, bindMeta('https://json-schema.org/draft/2020-12/schema')),
    withoutReferenceFormat,
  ),
  '2020-12',
);
export const openapi30Source = createSource(changed([openapi30], referenceAsCondition), '4');
export const openapi31Source = createOpenapi31Source(openapi31Dialect.$id);
export const openapi31AnyDialectSource = createOpenapi31Source(
  `${openapi31Schema.$id}#/$defs/schema`,
);

export function createSource(documents: readonly unknown[], draft: SchemaDraft): Source {
  const lookup: Source['lookup'] = Object.create(null);
  const [root] = documents.map((document) => {
    if (!isSchema(document)) throw new TypeError('A schema must be an object or a boolean.');
    dereference(document, lookup, baseUri);
    return document;
  });
  return { root, lookup, draft };
}

function createOpenapi31Source(metaTarget: string): Source {
  const documents = [openapi31Schema, openapi31Dialect, openapi31Meta, ...draft202012];
  return createSource(changed(documents, bindMeta(metaTarget)), '2020-12');
}

export function isSchema(value: unknown): value is Schema | boolean {
  return isObject(value) || typeof value === 'boolean';
}

function changed(documents: readonly unknown[], change: Change): unknown[] {
  const copy = (part: unknown): unknown => {
    if (Array.isArray(part)) return part.map(copy);
    if (!isObject(part)) return part;
    return Object.fromEntries(
      Object.entries(change(part)).map(([key, value]) => [key, copy(value)]),
    );
  };
  return documents.map(copy);
}

function bindMeta($ref: string): Change {
  return ({ $dynamicRef, ...rest }) => {
    if ($dynamicRef === undefined) return rest;
    return $dynamicRef === '#meta' ? { ...rest, $ref } : { ...rest, $dynamicRef };
  };
}

function withoutReferenceFormat({ format, ...rest }: Record<string, unknown>) {
  return format === undefined || format === 'uri-reference' ? rest : { ...rest, format };
}

function referenceAsCondition(part: Record<string, unknown>): Record<string, unknown> {
  const { oneOf, ...rest } = part;
  if (!Array.isArray(oneOf) || oneOf.length !== 2) return part;
  const other: unknown[] = oneOf.filter((option) => child(option, '$ref') !== reference.$ref);
  if (other.length !== 1) return part;
  return { ...rest, if: { type: 'object', required: ['$ref'] }, then: reference, else: other[0] };
}
