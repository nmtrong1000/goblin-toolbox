import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check } from '#/check.ts';
import { ValidatorError } from '#/errors.ts';

const versions = ['3.0.3', '3.1.0'];
const run = (document: string) => check({ kind: 'openapi', document });
const runJson = (document: unknown) => run(JSON.stringify(document));
const places = (document: unknown) =>
  runJson(document).errors.map(({ path, rule }) => `${path} ${rule}`);
const errorCode = (document: string) => {
  try {
    run(document);
  } catch (error) {
    return error instanceof ValidatorError ? error.code : error;
  }
  return undefined;
};

const responses = { 200: { description: 'OK' } };
const withOperation = (openapi: string, operation: object, rest: object = {}) => ({
  openapi,
  info: { title: 'Test', version: '1' },
  paths: { '/a': { get: operation } },
  ...rest,
});
const withSchemas = (openapi: string, schemas: object, rest: object = {}) =>
  withOperation(openapi, { responses }, { components: { schemas }, ...rest });
const withSchema = (schema: object) => ({
  responses: { 200: { description: 'OK', content: { 'text/plain': schema } } },
});
const valid = { valid: true, errorCount: 0, errors: [] };

describe('check with an OpenAPI document', () => {
  it('needs responses in 3.0 and not in 3.1', () => {
    expect(places(withOperation('3.0.3', {}))).toEqual(['/paths/~1a/get required']);
    expect(runJson(withOperation('3.1.0', {}))).toEqual(valid);
  });

  it.each(['mock-data', 'markdown-to-pdf', 'validator'])(
    'accepts the openapi.yaml of %s',
    (slug) => {
      const url = new URL(`../../../${slug}/docs/openapi.yaml`, import.meta.url);
      expect(run(readFileSync(url, 'utf8'))).toEqual(valid);
    },
  );

  it.each([
    ['openapi: 2.0', '/openapi enum'],
    ['openapi: 3.1', '/openapi enum'],
    ['openapi: "3.2.0"', '/openapi enum'],
    ['openapi: "3.0"', '/openapi enum'],
    ['swagger: "2.0"', ' required'],
    ['just text', ' type'],
    ['[1]', ' type'],
    ['', ' type'],
  ])('gives one error for %j', (document, place) => {
    const result = run(document);
    expect(result.errorCount).toBe(1);
    expect(result.errors.map(({ path, rule }) => `${path} ${rule}`)).toEqual([place]);
  });

  it.each(versions)('gives one error at the place of each mistake in %s', (version) => {
    const type = { A: { type: 'object', properties: { x: { type: 'strng' } } } };
    expect([
      places(withOperation(version, { responses: { 200: {} } })),
      places(withOperation(version, { responses, sumary: 'x' })),
      places(withSchemas(version, type)).map((place) => place.split(' ')[0]),
    ]).toEqual([
      ['/paths/~1a/get/responses/200 required'],
      [
        `/paths/~1a/get/sumary ${version === '3.0.3' ? 'additionalProperties' : 'unevaluatedProperties'}`,
      ],
      ['/components/schemas/A/properties/x/type'],
    ]);
  });

  it('gives one error for a path parameter that is not required in 3.0', () => {
    const parameters = [{ name: 'id', in: 'path', schema: { type: 'string' } }];
    expect(places(withOperation('3.0.3', { responses, parameters }))).toEqual([
      '/paths/~1a/get/parameters/0 oneOf',
    ]);
  });

  it('does not blame the fields next to a mistake in 3.1', () => {
    const schema = { type: 'strng' };
    const parameters = [
      { name: 'id', in: 'path', required: true, style: 'simple', explode: true, schema },
    ];
    expect(places(withOperation('3.1.0', { parameters, sumary: 'x' }))).toEqual([
      '/paths/~1a/get/parameters/0/schema/type anyOf',
      '/paths/~1a/get/sumary unevaluatedProperties',
    ]);
  });

  it('gives one error for a schema that is not an object in 3.1', () => {
    expect(places(withSchemas('3.1.0', { A: { properties: { name: 'string' } } }))).toEqual([
      '/components/schemas/A/properties/name type',
    ]);
  });

  it('reports a missing field and the misspelled one in 3.1', () => {
    const document = { openapi: '3.1.0', info: { title: 'T', versoin: '1' }, paths: {} };
    expect(places(document)).toEqual(['/info required', '/info/versoin unevaluatedProperties']);
  });

  it('reads JSON with a byte order mark', () => {
    expect(run(`\uFEFF${JSON.stringify(withOperation('3.1.0', {}))}`)).toEqual(valid);
  });

  it('counts the errors of the schema and the broken references together', () => {
    const wrong = Array.from({ length: 40 }, (_, index) => [`W${index}`, { type: 'strng' }]);
    const broken = Array.from({ length: 40 }, (_, index) => [`B${index}`, { $ref: '#/nope' }]);
    const result = runJson(withSchemas('3.1.0', Object.fromEntries([...wrong, ...broken])));
    expect(result.errorCount).toBe(80);
    expect(result.errors.map(({ rule }) => rule)).toEqual([
      ...Array(40).fill('anyOf'),
      ...Array(10).fill('$ref'),
    ]);
  });

  it('asks for more than 0 where 3.0 excludes the minimum', () => {
    const result = runJson(withSchemas('3.0.3', { A: { multipleOf: 0 } }));
    expect(result.errors).toEqual([
      {
        path: '/components/schemas/A/multipleOf',
        rule: 'exclusiveMinimum',
        message: 'Must be more than 0.',
      },
    ]);
  });

  it('checks schema objects by the OpenAPI dialect only when the document uses it', () => {
    const wrong = { A: { type: 'strng' } };
    const base = 'https://spec.openapis.org/oas/3.1/dialect/base';
    const other = 'https://json-schema.org/draft/2020-12/schema';
    expect(places(withSchemas('3.1.0', wrong, { jsonSchemaDialect: base }))).toEqual([
      '/components/schemas/A/type anyOf',
    ]);
    expect(places(withSchemas('3.1.0', wrong, { jsonSchemaDialect: other }))).toEqual([]);
    expect(places(withSchemas('3.1.0', { A: 1 }, { jsonSchemaDialect: other }))).toEqual([
      '/components/schemas/A type',
    ]);
  });
});

describe('$schema in a 3.1 schema object', () => {
  const $schema = 'https://json-schema.org/draft/2020-12/schema';

  it('is allowed', () => {
    expect(runJson(withSchemas('3.1.0', { A: { $schema, type: 'string' } }))).toEqual(valid);
  });

  it('does not hide a wrong type', () => {
    expect(places(withSchemas('3.1.0', { A: { $schema, type: 'strng' } }))).toEqual([
      '/components/schemas/A/type anyOf',
    ]);
  });
});

describe('local $ref', () => {
  it.each(versions)('must point to something that exists in %s', (version) => {
    const missing = { $ref: '#/components/schemas/Missing' };
    const result = runJson(withOperation(version, withSchema({ schema: missing })));
    expect(result).toEqual({
      valid: false,
      errorCount: 1,
      errors: [
        {
          path: '/paths/~1a/get/responses/200/content/text~1plain/schema/$ref',
          rule: '$ref',
          message: 'Must point to a part that exists.',
        },
      ],
    });
  });

  it('may use escaped keys and list positions, but not inherited names', () => {
    const schemas = {
      A: { type: 'object', properties: { 'a/b c': { type: 'string' } } },
      B: { $ref: '#/components/schemas/A/properties/a~1b%20c' },
      C: { allOf: [{ $ref: '#/components/schemas/C2/allOf/0' }] },
      C2: { allOf: [{ type: 'string' }] },
      D: { $ref: '#/components/schemas/constructor' },
      E: { $ref: '#/components/schemas/C2/allOf/length' },
      F: { $ref: '#/%' },
      G: { $ref: 'other.yaml#/A' },
    };
    expect(places(withSchemas('3.1.0', schemas))).toEqual([
      '/components/schemas/F/$ref format',
      '/components/schemas/D/$ref $ref',
      '/components/schemas/E/$ref $ref',
      '/components/schemas/F/$ref $ref',
    ]);
  });

  it('is ignored inside plain data', () => {
    const $ref = '#/nope';
    const schemas = {
      A: {
        type: 'object',
        properties: { $ref: { type: 'string' } },
        example: { $ref },
        default: { $ref },
        enum: [{ $ref }],
      },
    };
    const examples = { a: { value: { $ref } } };
    for (const version of versions) {
      expect(runJson(withSchemas(version, schemas))).toEqual(valid);
      expect(runJson(withOperation(version, withSchema({ examples })))).toEqual(valid);
    }
    expect(runJson(withSchemas('3.1.0', { A: { const: { $ref }, examples: [{ $ref }] } }))).toEqual(
      valid,
    );
  });

  it('is checked in parts named like plain data', () => {
    const $ref = '#/nope';
    const document = withOperation(
      '3.0.3',
      { responses: { default: { $ref } } },
      {
        components: {
          schemas: { example: { properties: { enum: { $ref } } } },
          examples: { value: { $ref } },
        },
      },
    );
    expect(places(document)).toEqual([
      '/paths/~1a/get/responses/default/$ref $ref',
      '/components/schemas/example/properties/enum/$ref $ref',
      '/components/examples/value/$ref $ref',
    ]);
  });

  it('starts at the schema that has its own $id', () => {
    const schemas = {
      A: { $id: 'https://example.com/a', $ref: '#/$defs/b', $defs: { b: { type: 'string' } } },
    };
    expect(runJson(withSchemas('3.1.0', schemas))).toEqual(valid);
  });
});

describe('YAML', () => {
  const head = 'openapi: 3.1.0\ninfo: { title: T, version: "1" }\n';

  it.each([
    [`${head}paths: [\ncomponents: {}\nservers: []\n`, 4],
    [`${head}paths: "a" b\ncomponents: {}\nservers: []\n`, 3],
    [`${head}paths: *secret\ncomponents: {}\nservers: []\n`, 3],
    [`${head}info: {}\n`, 3],
    [`${head}---\na: 1\n`, 3],
    [`${head}paths: { /a: {} }\npaths: {}\n`, 4],
    [`${head}x-a:\n  200: a\n  "200": b\n`, 5],
    ['{\n"openapi": "3.1.0",\n}', 3],
  ])('reports %j as a parse error with its line', (document, line) => {
    expect(run(document)).toEqual({
      valid: false,
      errorCount: 1,
      errors: [{ path: '', rule: 'parse', message: `Cannot be read. See line ${line}.`, line }],
    });
  });

  it('reads a map with many keys in linear time', () => {
    const keys = Array.from({ length: 60_000 }, (_, index) => `x-${index}: 1\n`).join('');
    const startedAt = performance.now();
    expect(run(`${head}paths: {}\n${keys}`)).toEqual(valid);
    expect(performance.now() - startedAt).toBeLessThan(5_000);
  }, 30_000);

  it('may use one anchor many times', () => {
    const paths = Array.from({ length: 150 }, (_, index) => `  /p${index}: *item\n`).join('');
    expect(run(`${head}components: { pathItems: { a: &item {} } }\npaths:\n${paths}`)).toEqual(
      valid,
    );
  });

  it('fails for a value that contains itself', () => {
    expect(errorCode(`${head}paths: {}\nx-self: &a [*a]\n`)).toBe('CHECK_FAILED');
  });

  it('fails for a value nested too deeply', () => {
    const value = `${'['.repeat(20_000)}${']'.repeat(20_000)}`;
    expect(errorCode(`${head}paths: {}\nx-deep: ${value}\n`)).toBe('CHECK_FAILED');
  });

  it('fails for aliases that grow without end', () => {
    const lines = Array.from(
      { length: 30 },
      (_, index) => `x-${index + 1}: &a${index + 1} [${`*a${index},`.repeat(9)}]\n`,
    );
    expect(errorCode(`${head}paths: {}\nx-0: &a0 [1]\n${lines.join('')}`)).toBe('CHECK_FAILED');
  });
});
