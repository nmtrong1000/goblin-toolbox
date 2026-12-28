/*
 * Error messages never pass on the reason that V8 or js-yaml gives: both quote the input. js-yaml
 * can also throw errors that are not a YAMLException, so every error counts as invalid YAML. When it
 * writes, its patterns run out of stack on one string of a few million characters.
 */
import { CORE_SCHEMA, dump, load, mergeTag, YAMLException } from 'js-yaml';
import { SlicerError } from '#/errors.ts';
import { utf8Length } from '#/limits.ts';
import { createOutputSize, isFilled, maxDepth } from '#/outputSize.ts';
import type { SpecFormat } from '#/schema.ts';
import { getOwn, isObject, type JsonObject } from '#/values.ts';

export type OpenApiDocument = JsonObject;

const yamlSchema = CORE_SCHEMA.withTags(mergeTag);

export function parseSpec(text: string): { document: OpenApiDocument; format: SpecFormat } {
  const { value, format } = parseText(text.replace(/^\uFEFF/, ''));
  if (!isObject(value)) throw invalid('The document must be an object.');

  const version = getOwn(value, 'openapi');
  if (typeof version !== 'string' || !/^3\.[01]\./.test(version)) {
    throw invalid('The field openapi must be a string that starts with 3.0. or 3.1.');
  }
  if (!isObject(getOwn(value, 'info'))) throw invalid('The field info must be an object.');
  const pathsMayBeMissing = version.startsWith('3.1.') && !Object.hasOwn(value, 'paths');
  if (!pathsMayBeMissing && !isObject(getOwn(value, 'paths'))) {
    throw invalid('The field paths must be an object.');
  }
  return { document: value, format };
}

export function formatDocument(document: OpenApiDocument, format: SpecFormat): string {
  checkSize(document, format);
  const text = format === 'json' ? `${JSON.stringify(document, null, 2)}\n` : writeYaml(document);
  createOutputSize().add(utf8Length(text));
  return text;
}

function writeYaml(document: OpenApiDocument): string {
  try {
    return dump(document, { noRefs: true, lineWidth: -1 });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new SlicerError('OUTPUT_TOO_LARGE', 'A text in the output is too long for YAML.');
  }
}

function parseText(text: string): { value: unknown; format: SpecFormat } {
  try {
    return { value: JSON.parse(text), format: 'json' };
  } catch {
    return { value: parseYaml(text), format: 'yaml' };
  }
}

function parseYaml(text: string): unknown {
  try {
    return load(text, { schema: yamlSchema, maxDepth });
  } catch (error) {
    const mark = error instanceof YAMLException ? error.mark : undefined;
    const place = mark ? ` See line ${mark.line + 1}.` : '';
    throw invalid(`The text is not valid JSON or YAML.${place}`);
  }
}

function invalid(message: string) {
  return new SlicerError('INVALID_SPEC', message);
}

function checkSize(document: OpenApiDocument, format: SpecFormat) {
  const size = createOutputSize();

  function visit(value: unknown, depth: number, key?: string) {
    size.addNode(depth, key, value);
    const indent = 2 * (depth - 1);
    if (format === 'json' && isFilled(value)) size.add(indent);
    if (format === 'yaml' && typeof value === 'string') {
      for (const _line of value.matchAll(/\n[^\n]/g)) size.add(indent);
    }
    if (Array.isArray(value)) value.forEach((item) => visit(item, depth + 1));
    else if (isObject(value)) {
      for (const [name, item] of Object.entries(value)) visit(item, depth + 1, name);
    }
  }

  for (const [name, item] of Object.entries(document)) visit(item, 1, name);
}
