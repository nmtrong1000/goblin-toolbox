import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDocument, parseSpec } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { limits } from '#/limits.ts';

const petstoreYaml = readFileSync(new URL('fixtures/petstoreSmall.yaml', import.meta.url), 'utf8');
const head = 'openapi: 3.0.3\ninfo: { title: a, version: "1" }\npaths: {}\n';
const errorOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof SlicerError) return error;
    throw error;
  }
  return undefined;
};
const nested = (depth: number, leaf = 'x'): unknown =>
  Array.from({ length: depth }).reduce<unknown>((inner) => [inner], leaf);

describe('parseSpec', () => {
  it('reads the same document from YAML and JSON and names the format', () => {
    const yaml = parseSpec(petstoreYaml);
    const json = parseSpec(JSON.stringify(yaml.document));

    expect(yaml.format).toBe('yaml');
    expect(json.format).toBe('json');
    expect(yaml.document.openapi).toBe('3.0.3');
    expect(json.document).toEqual(yaml.document);
  });

  it('accepts a byte order mark, and 3.1 without paths', () => {
    expect(parseSpec('\uFEFF{"openapi":"3.1.0","info":{}}')).toEqual({
      document: { openapi: '3.1.0', info: {} },
      format: 'json',
    });
  });

  it('applies YAML merge keys', () => {
    const { document } = parseSpec(`${head}x-a: &a { b: 1 }\nx-c: { <<: *a, d: 2 }\n`);

    expect(document['x-c']).toEqual({ b: 1, d: 2 });
  });

  it.each([
    ['plain text', 'SECRET'],
    ['empty text', ''],
    ['Swagger 2.0', '{"swagger":"2.0","info":{"title":"SECRET"},"paths":{}}'],
    ['OpenAPI 3.2', 'openapi: 3.2.0\ninfo: { title: SECRET }\npaths: {}'],
    ['a version that is a number', 'openapi: 3.1\ninfo: { title: SECRET }\npaths: {}'],
    ['broken JSON', '{"openapi":"3.0.3","SECRET":SECRET SECRET}}'],
    ['broken YAML', 'openapi: 3.0.3\ninfo: *SECRET'],
    ['a YAML tag that is not known', 'openapi: 3.0.3\ninfo: !SECRET a'],
    ['two YAML documents', 'SECRET: 1\n---\nSECRET: 2'],
    ['no info', '{"openapi":"3.0.3","SECRET":1,"paths":{}}'],
    ['no paths in 3.0', '{"openapi":"3.0.3","info":{"title":"SECRET"}}'],
    ['paths that is a list', '{"openapi":"3.1.0","info":{},"paths":["SECRET"]}'],
    ['a list', '["SECRET"]'],
    ['null', 'null'],
  ])('refuses %s without text from the input in the message', (_name, text) => {
    const error = errorOf(() => parseSpec(text));

    expect(error?.code).toBe('INVALID_SPEC');
    expect(error?.message).not.toContain('SECRET');
    expect(error?.cause).toBeUndefined();
  });

  it.each([
    ['openapi: 3.0.3\ninfo: *missing', { kind: 'SYNTAX_LINE', line: 2 }],
    ['{\n\t"openapi": "3.0.3"\n\t"info": {}\n}', { kind: 'SYNTAX_LINE', line: 3 }],
    ['a: 1\n---\nb: 2', { kind: 'SYNTAX' }],
    ['hello', { kind: 'NOT_OPENAPI' }],
    ['{"swagger":"2.0"}', { kind: 'SWAGGER' }],
    ['{"info":{},"paths":{}}', { kind: 'VERSION' }],
    ['{"openapi":"3.2.0"}', { kind: 'VERSION' }],
    ['{"openapi":"3.0.3","paths":{}}', { kind: 'FIELD', field: 'info' }],
    ['{"openapi":"3.0.3","info":{}}', { kind: 'FIELD', field: 'paths' }],
    [`a: ${'['.repeat(300)}${']'.repeat(300)}`, { kind: 'TOO_DEEP', limit: 200 }],
  ])('says what is wrong with %j', (text, detail) => {
    const error = errorOf(() => parseSpec(text));

    expect(error?.code).toBe('INVALID_SPEC');
    expect(error?.detail).toEqual(detail);
  });
});

describe('formatDocument', () => {
  it('writes JSON with 2 spaces and a final newline', () => {
    expect(formatDocument({ a: [1] }, 'json')).toBe('{\n  "a": [\n    1\n  ]\n}\n');
  });

  it('writes YAML that reads back to the same content', () => {
    const { document } = parseSpec(petstoreYaml);

    expect(parseSpec(formatDocument(document, 'yaml'))).toEqual({ document, format: 'yaml' });
    expect(parseSpec(formatDocument(document, 'json'))).toEqual({ document, format: 'json' });
  });

  it('keeps strings that look like another type', () => {
    const { document } = parseSpec(
      `${head}x-values: [no, 2020-01-01, "200", "1e3", "null", "0x1F", "true", 5, true, null]\n`,
    );
    const values = ['no', '2020-01-01', '200', '1e3', 'null', '0x1F', 'true', 5, true, null];

    expect(document['x-values']).toEqual(values);
    const yaml = formatDocument(document, 'yaml');
    expect(parseSpec(yaml).document['x-values']).toEqual(values);
    expect(yaml).toContain("- 'no'\n  - '2020-01-01'\n");
  });

  it('writes YAML just under the output limit', () => {
    const nested = (depth: number): unknown => (depth === 0 ? 1 : { k: nested(depth - 1) });
    const document = Object.fromEntries(
      Array.from({ length: 110 }, (_, index) => [`p${index}`, nested(190)]),
    );
    const bytes =
      110 * Array.from({ length: 190 }, (_, i) => 2 * (i + 1) + 3).reduce((a, b) => a + b);
    const rest = limits.outputBytes - bytes;

    expect(
      formatDocument({ ...document, text: 'x'.repeat(rest - 1000) }, 'yaml').length,
    ).toBeGreaterThan(limits.outputBytes - 1000);
  });

  it('writes YAML without anchors and without folded lines', () => {
    const shared = { text: 'word '.repeat(60).trim() };

    expect(formatDocument({ a: shared, b: shared }, 'yaml')).toBe(
      `a:\n  text: ${shared.text}\nb:\n  text: ${shared.text}\n`,
    );
  });

  it.each(['json', 'yaml'] as const)('accepts 4,400,000 bytes of %s and not one more', (format) => {
    const withLast = (last: string) => ({ a: Array(4).fill('x'.repeat(1_000_000)), last });
    const rest = formatDocument(withLast('x'), format).length - 1;
    const last = 'x'.repeat(4_400_000 - rest);
    const tooLarge = [`${last}x`, last.replace('x', 'é')];

    expect(formatDocument(withLast(last), format)).toHaveLength(4_400_000);
    for (const text of tooLarge) {
      expect(errorOf(() => formatDocument(withLast(text), format))?.code).toBe('OUTPUT_TOO_LARGE');
    }
  });

  it('gives an error for one text that js-yaml cannot write', () => {
    const document = { a: 'x'.repeat(4_300_000) };

    expect(errorOf(() => formatDocument(document, 'yaml'))?.code).toBe('OUTPUT_TOO_LARGE');
    expect(formatDocument(document, 'json')).toHaveLength(4_300_014);
  });

  it.each([
    [
      'aliases that double 30 times',
      () => {
        const levels = Array.from(
          { length: 30 },
          (_, index) => `x-${index + 1}: &a${index + 1} [*a${index}, *a${index}]`,
        );
        return parseSpec(`${head}x-0: &a0 [x]\n${levels.join('\n')}\n`).document;
      },
      'OUTPUT_TOO_LARGE',
    ],
    [
      'an alias that contains itself',
      () => parseSpec(`${head}x-a: &a [*a, *a]\n`).document,
      'INVALID_SPEC',
    ],
    ['10,000 levels', () => ({ a: nested(10_000) }), 'INVALID_SPEC'],
    [
      'many lists of 190 levels',
      () => ({ a: Array.from({ length: 12_000 }, () => nested(190)) }),
      'OUTPUT_TOO_LARGE',
    ],
    [
      'a text of many lines at 190 levels',
      () => ({ a: nested(190, 'a\n'.repeat(1_900_000)) }),
      'OUTPUT_TOO_LARGE',
    ],
  ])('stops in under 1 second: %s', (_name, build, code) => {
    const document = build();

    for (const format of ['json', 'yaml'] as const) {
      const start = performance.now();
      const error = errorOf(() => formatDocument(document, format));

      expect(error?.code).toBe(code);
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});
