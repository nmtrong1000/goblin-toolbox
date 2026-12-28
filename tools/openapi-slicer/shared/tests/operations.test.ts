import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSpec } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { formatOperationList, listOperations } from '#/operations.ts';

const petstoreYaml = readFileSync(new URL('fixtures/petstoreSmall.yaml', import.meta.url), 'utf8');
const documentWith = (paths: unknown, more = {}) => ({
  openapi: '3.1.0',
  info: { title: 'a', version: '1' },
  paths,
  ...more,
});
const listText = (paths: unknown, more = {}) =>
  formatOperationList(listOperations(documentWith(paths, more)));
const errorCode = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof SlicerError ? error.code : String(error);
  }
  return undefined;
};

describe('operation list', () => {
  it.each([
    ['YAML', petstoreYaml],
    ['JSON', JSON.stringify(parseSpec(petstoreYaml).document)],
  ])('has one line per operation, in the order of the document, from %s', (_name, text) => {
    expect(formatOperationList(listOperations(parseSpec(text).document))).toBe(
      'GET\t/pets\tlistPets\tList pets\n' +
        'GET\t/pets/{id}\tgetPet\tGet one pet\n' +
        'POST\t/orders\tcreateOrder\tCreate an order\n',
    );
  });

  it('gives method, path, operationId, summary and tags', () => {
    const paths = {
      '/a': { put: { operationId: 'putA', summary: 'Put', tags: ['x', 1] }, get: {} },
    };

    expect(listOperations(documentWith(paths))).toEqual([
      { method: 'put', path: '/a', operationId: 'putA', summary: 'Put', tags: ['x'] },
      { method: 'get', path: '/a' },
    ]);
  });

  it('keeps the third column empty without an operationId and drops empty columns at the end', () => {
    expect(listText({ '/a': { get: { summary: 'S' }, put: { operationId: 'p' }, post: {} } })).toBe(
      'GET\t/a\t\tS\nPUT\t/a\tp\nPOST\t/a\n',
    );
  });

  it('puts a summary with line breaks or tabs on one line', () => {
    expect(listText({ '/a': { get: { summary: 'one\ntwo\r\nthree\tfour\n' } } })).toBe(
      'GET\t/a\t\tone two three four\n',
    );
  });

  it('replaces control characters and line separators, so one operation stays on one line', () => {
    const summary = 'a\u001b[31mb\u0007c\u0085d\u2028e\u000bf';

    expect(listText({ '/a\u001b': { get: { operationId: 'x\u0000y', summary } } })).toBe(
      'GET\t/a \tx y\ta [31mb c d e f\n',
    );
  });

  it('refuses a document with more than 10,000 operations', () => {
    const paths = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, index) => [`/${index}`, { get: {} }]));

    expect(listOperations(documentWith(paths(10_000)))).toHaveLength(10_000);
    expect(errorCode(() => listOperations(documentWith(paths(10_001))))).toBe('INVALID_SPEC');
  });

  it('ignores keys that are not operations', () => {
    expect(
      listText({
        '/a': { parameters: [], summary: 'S', 'x-get': {}, get: null, constructor: {} },
        '/b': null,
        'x-paths': { get: {} },
      }),
    ).toBe('');
    expect(listOperations({ openapi: '3.1.0', info: {} })).toEqual([]);
  });

  it('follows a local reference on a path item, but not an external one', () => {
    const paths = {
      '/a': { $ref: '#/components/pathItems/Shared' },
      '/b': { $ref: '#/paths/~1a' },
      '/c': { $ref: './paths.yaml#/c', put: { operationId: 'own' } },
      '/d': { $ref: '#/components/pathItems/Missing' },
    };
    const components = { pathItems: { Shared: { get: { operationId: 'shared' } } } };

    expect(listText(paths, { components })).toBe(
      'GET\t/a\tshared\nGET\t/b\tshared\nPUT\t/c\town\n',
    );
  });

  it('refuses path items that refer to each other in a loop', () => {
    const paths = { '/a': { $ref: '#/paths/~1b' }, '/b': { $ref: '#/paths/~1a' } };

    expect(errorCode(() => listText(paths))).toBe('INVALID_SPEC');
  });

  it('lists a path named like an Object member', () => {
    const { document } = parseSpec(
      '{"openapi":"3.1.0","info":{},"paths":{"__proto__":{"get":{}},"constructor":{"get":{}}}}',
    );

    expect(formatOperationList(listOperations(document))).toBe(
      'GET\t__proto__\nGET\tconstructor\n',
    );
  });

  it.each([
    ['a huge summary', { get: { summary: 'x'.repeat(1_000_000) } }, {}],
    [
      'a huge list of tags',
      { get: { summary: 'x'.repeat(500), tags: Array(500_000).fill('t') } },
      {},
    ],
    [
      'a huge path item',
      { $ref: '#/x-item' },
      {
        'x-item': Object.fromEntries([
          ...Array.from({ length: 200_000 }, (_, index) => [`x-${index}`, 1]),
          ['get', { summary: 'x'.repeat(500) }],
        ]),
      },
    ],
  ])('stops in under 1 second when 10,000 paths share %s', (_name, item, more) => {
    const paths = Object.fromEntries(
      Array.from({ length: 10_000 }, (_, index) => [`/${index}`, item]),
    );
    const start = performance.now();

    expect(errorCode(() => listText(paths, more))).toBe('OUTPUT_TOO_LARGE');
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
