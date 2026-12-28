import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatDocument, parseSpec, type OpenApiDocument } from '#/document.ts';
import { SlicerError } from '#/errors.ts';
import { sliceRequestSchema, type OperationSelector } from '#/schema.ts';
import { sliceDocument } from '#/slice.ts';
import { entriesOf } from '#/values.ts';

const fixture = (name: string) =>
  parseSpec(readFileSync(new URL(`fixtures/${name}.yaml`, import.meta.url), 'utf8')).document;
const petstore = fixture('petstoreSmall');
const componentKinds = fixture('componentKinds');

const documentWith = (operation: unknown, more = {}): OpenApiDocument => ({
  openapi: '3.1.0',
  info: { title: 'a', version: '1' },
  paths: { '/a': { get: operation } },
  ...more,
});
const responding = (schema: unknown) => ({
  responses: { '200': { description: 'OK', content: { 'application/json': { schema } } } },
});
const getA: OperationSelector[] = [{ method: 'get', path: '/a' }];
const sliceA = (operation: unknown, more = {}) =>
  sliceDocument(documentWith(operation, more), getA);
const names = (document: OpenApiDocument) =>
  Object.fromEntries(
    entriesOf(document.components).map(([section, entries]) => [
      section,
      entriesOf(entries).map(([name]) => name),
    ]),
  );
const schemaNames = (document: OpenApiDocument) => names(document).schemas;
const reference = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const errorOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof SlicerError) return error;
    throw error;
  }
  return undefined;
};

function lint(documents: OpenApiDocument[]) {
  const folder = mkdtempSync(path.join(tmpdir(), 'openapi-slicer-'));
  try {
    const files = documents.flatMap((document, index) =>
      (['json', 'yaml'] as const).map((format) => {
        const file = path.join(folder, `${index}.${format}`);
        writeFileSync(file, formatDocument(document, format));
        return file;
      }),
    );
    const { status, stdout, stderr } = spawnSync(
      fileURLToPath(new URL('../node_modules/.bin/redocly', import.meta.url)),
      ['lint', ...files, '--extends=spec'],
      {
        cwd: folder,
        encoding: 'utf8',
        env: { ...process.env, REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' },
      },
    );
    return { status, output: `${stdout}${stderr}` };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('sliceDocument', () => {
  it('keeps one operation and only the schemas it refers to', () => {
    const slice = sliceDocument(petstore, [{ operationId: 'getPet' }]);

    expect(Object.keys(slice)).toEqual(['openapi', 'info', 'servers', 'paths', 'components']);
    expect(slice.info).toEqual(petstore.info);
    expect(slice.servers).toEqual(petstore.servers);
    expect(slice.paths).toEqual({
      '/pets/{id}': expect.objectContaining({
        parameters: [expect.objectContaining({ name: 'id' })],
        get: expect.objectContaining({ operationId: 'getPet' }),
      }),
    });
    expect(names(slice)).toEqual({ schemas: ['Pet', 'Category', 'Error'] });
  });

  it.each(['get', 'GET'])('finds the same operation by %s and path', (method) => {
    const request = sliceRequestSchema.parse({
      spec: 'x',
      operations: [{ method, path: '/pets/{id}' }],
    });

    expect(sliceDocument(petstore, request.operations)).toEqual(
      sliceDocument(petstore, [{ operationId: 'getPet' }]),
    );
  });

  it('keeps the order of the document and counts an operation once', () => {
    const slice = sliceDocument(petstore, [
      { operationId: 'createOrder' },
      { operationId: 'listPets' },
      { method: 'post', path: '/orders' },
    ]);

    expect(entriesOf(slice.paths).map(([name]) => name)).toEqual(['/pets', '/orders']);
    expect(schemaNames(slice)).toEqual(['Pet', 'Category', 'Order']);
  });

  it('keeps only the used components of every kind and the used tags', () => {
    const slice = sliceDocument(componentKinds, [{ operationId: 'createPet' }]);

    expect(names(slice)).toEqual({
      securitySchemes: ['usedToken', 'usedKey'],
      headers: ['UsedHeader'],
      responses: ['UsedResponse'],
      parameters: ['UsedParameter'],
      requestBodies: ['UsedBody'],
    });
    expect(slice.tags).toEqual([{ name: 'pets', description: 'Pets' }]);
    expect(slice.security).toEqual([{ usedKey: [] }]);
    expect(slice.paths).toEqual({
      '/pets': {
        parameters: [{ $ref: '#/components/parameters/UsedParameter' }],
        post: expect.anything(),
      },
    });
  });

  it('gives documents that the OpenAPI validator accepts', { timeout: 60_000 }, () => {
    const target = '#/paths/~1orders/post/requestBody/content/application~1json/schema';
    const referred = {
      ...petstore,
      paths: Object.fromEntries([
        ...entriesOf(petstore.paths),
        ['/a', { get: responding({ $ref: target }) }],
      ]),
    };
    const { status, output } = lint([
      petstore,
      componentKinds,
      sliceDocument(petstore, [{ operationId: 'getPet' }]),
      sliceDocument(componentKinds, [{ operationId: 'createPet' }]),
      sliceDocument(componentKinds, [{ operationId: 'listPets' }]),
      sliceDocument(referred, getA),
    ]);

    expect(status, output).toBe(0);
  });

  it('leaves out other root fields, components and tags when none are used', () => {
    const slice = sliceA(
      {},
      {
        jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
        webhooks: { w: {} },
        externalDocs: {},
        'x-root': 1,
        tags: [{ name: 'unused' }],
        components: { schemas: { Unused: {} } },
      },
    );

    expect(Object.keys(slice)).toEqual(['openapi', 'info', 'paths', 'jsonSchemaDialect']);
  });

  it('ends for schemas that refer to themselves or to each other', () => {
    const slice = sliceA(responding({ anyOf: [reference('Node'), reference('A')] }), {
      components: {
        schemas: {
          Node: { properties: { children: { type: 'array', items: reference('Node') } } },
          A: { properties: { b: reference('B') } },
          B: { properties: { a: reference('A') } },
          C: reference('A'),
        },
      },
    });

    expect(schemaNames(slice)).toEqual(['Node', 'A', 'B']);
  });

  it('follows discriminator mappings by name and by reference', () => {
    const schemas = {
      Pet: {
        discriminator: {
          propertyName: 'kind',
          mapping: { cat: 'Cat', dog: '#/components/schemas/Dog', bird: './bird.yaml' },
        },
      },
      Cat: {},
      Dog: {},
      Fish: {},
    };

    expect(schemaNames(sliceA(responding(reference('Pet')), { components: { schemas } }))).toEqual([
      'Pet',
      'Cat',
      'Dog',
    ]);
  });

  it('follows $dynamicRef and references by anchor', () => {
    const schemas = {
      Tree: { $dynamicAnchor: 'node', items: { $dynamicRef: '#node' } },
      OtherTree: { $dynamicAnchor: 'node' },
      Named: { $defs: { inner: { $anchor: 'inner' } } },
      Pointed: {},
      Unused: { $anchor: 'unused' },
    };
    const slice = sliceA(
      responding({
        anyOf: [
          { $dynamicRef: '#node' },
          { $ref: '#inner' },
          { $dynamicRef: '#/components/schemas/Pointed' },
        ],
      }),
      { components: { schemas } },
    );

    expect(schemaNames(slice)).toEqual(['Tree', 'Named', 'Pointed']);
  });

  it('uses the anchor of the component that refers to it before another one', () => {
    const schemas = {
      First: { $dynamicAnchor: 'node' },
      Second: { $dynamicAnchor: 'node', items: { $dynamicRef: '#node' } },
    };

    expect(
      schemaNames(sliceA(responding(reference('Second')), { components: { schemas } })),
    ).toEqual(['Second']);
  });

  it('keeps the whole component for a deep, escaped or percent-encoded pointer', () => {
    const schemas = {
      Pet: { properties: { id: { type: 'string' }, category: reference('Category') } },
      Category: {},
      'a/b~c d': {},
      Unused: {},
    };
    const slice = sliceA(
      responding({ anyOf: [reference('Pet/properties/id'), reference('a~1b~0c%20d')] }),
      { components: { schemas } },
    );

    expect(schemaNames(slice)).toEqual(['Pet', 'Category', 'a/b~c d']);
  });

  it('does not take properties named $ref, discriminator or security for references', () => {
    const schema = {
      properties: {
        $ref: { type: 'string' },
        discriminator: { type: 'string' },
        security: { type: 'string' },
      },
    };
    const slice = sliceA(responding(schema));

    expect(slice.paths).toEqual(documentWith(responding(schema)).paths);
  });

  it('leaves references to a file, to a URL and to nothing unchanged', () => {
    const operation = responding({
      anyOf: [
        { $ref: 'https://example.com/schemas/pet.json' },
        { $ref: './pet.yaml' },
        { $ref: './pet.yaml#/components/schemas/Pet' },
        { $ref: '#/components/schemas/Missing' },
        { $ref: '#/paths/~1missing/get' },
        { $ref: '#missing' },
        { $ref: '#/components/schemas/%E0%A4%A' },
      ],
    });

    const slice = sliceA(operation, { components: { schemas: { Pet: {} } } });

    expect(slice.paths).toEqual({ '/a': { get: operation } });
    expect(slice.components).toBeUndefined();
  });

  it('keeps the security schemes of callbacks', () => {
    const slice = sliceA(
      { callbacks: { done: { '{$url}': { post: { security: [{ key: [] }] } } } } },
      { components: { securitySchemes: { other: {}, key: {} } } },
    );

    expect(names(slice)).toEqual({ securitySchemes: ['key'] });
  });

  it('works with names of Object members', () => {
    const { document } = parseSpec(
      `{"openapi":"3.1.0","info":{},"paths":{"/a":{"get":{"x-refs":[
        {"$ref":"#/components/schemas/__proto__"},{"$ref":"#/components/schemas/toString"},
        {"$ref":"#/constructor/name"}]}}},
        "components":{"schemas":{"__proto__":{"type":"object"},"constructor":{}}}}`,
    );
    const slice = sliceDocument(document, getA);

    expect(formatDocument(slice, 'json')).toContain('"__proto__": {\n        "type": "object"');
    expect(schemaNames(slice)).toEqual(['__proto__']);
    expect(errorOf(() => sliceDocument(document, [{ operationId: 'constructor' }]))?.code).toBe(
      'OPERATION_NOT_FOUND',
    );
    expect(
      errorOf(() => sliceDocument(document, [{ method: 'get', path: '__proto__' }]))?.code,
    ).toBe('OPERATION_NOT_FOUND');
  });

  it('does not change the input and shares no object with it', () => {
    const before = structuredClone(componentKinds);
    const slice = sliceDocument(componentKinds, [{ operationId: 'createPet' }]);

    expect(componentKinds).toEqual(before);
    expect(slice.info).not.toBe(componentKinds.info);
  });

  it.each<OperationSelector>([{ operationId: 'SECRET' }, { method: 'put', path: '/SECRET' }])(
    'names only the position of an operation that is not there: %j',
    (missing) => {
      const error = errorOf(() => sliceDocument(petstore, [{ operationId: 'getPet' }, missing]));

      expect(error?.code).toBe('OPERATION_NOT_FOUND');
      expect(error?.message).toContain('operations[1]');
      expect(error?.message).not.toContain('SECRET');
    },
  );
});

describe('path items with a reference', () => {
  const shared = {
    parameters: [{ name: 'q', in: 'query' }],
    get: { operationId: 'sharedGet' },
    post: { operationId: 'sharedPost', requestBody: reference('Unused') },
  };
  const more = { components: { pathItems: { Shared: shared }, schemas: { Unused: {} } } };

  it('are put in place with only the chosen method', () => {
    const document = {
      ...documentWith({}, more),
      paths: { '/a': { $ref: '#/components/pathItems/Shared', summary: 'Own' } },
    };
    const slice = sliceDocument(document, [{ operationId: 'sharedGet' }]);

    expect(slice.paths).toEqual({
      '/a': { parameters: shared.parameters, get: shared.get, summary: 'Own' },
    });
    expect(slice.components).toBeUndefined();
  });

  it('keep a reference to another file', () => {
    const item = { $ref: './a.yaml', get: { operationId: 'own' } };

    expect(sliceDocument({ ...documentWith({}), paths: { '/a': item } }, getA).paths).toEqual({
      '/a': item,
    });
  });
});

describe('references into operations', () => {
  const pointer = '#/paths/~1orders/post/requestBody/content/application~1json/schema';
  const withPaths = (paths: object, more = {}) => ({ ...documentWith({}, more), paths });
  const orders = (schema: unknown) => ({
    post: { requestBody: { content: { 'application/json': { schema } } } },
  });
  const components = { schemas: { Order: {}, Unused: {} } };

  it('are replaced by a copy when the operation is not chosen', () => {
    const paths = {
      '/a': { get: responding({ $ref: pointer, description: 'Own' }) },
      '/orders': orders({ properties: { order: reference('Order') }, description: 'Target' }),
    };
    const slice = sliceDocument(withPaths(paths, { components }), getA);

    expect(slice.paths).toEqual({
      '/a': {
        get: responding({ properties: { order: reference('Order') }, description: 'Own' }),
      },
    });
    expect(schemaNames(slice)).toEqual(['Order']);
  });

  it('are replaced inside a copy and inside a component too', () => {
    const paths = {
      '/a': { get: responding(reference('Outer')) },
      '/b': { get: responding({ type: 'string' }) },
      '/orders': orders({
        items: { $ref: '#/paths/~1b/get/responses/200/content/application~1json/schema' },
      }),
    };
    const slice = sliceDocument(
      withPaths(paths, { components: { schemas: { Outer: { $ref: pointer } } } }),
      getA,
    );

    expect(slice.components).toEqual({ schemas: { Outer: { items: { type: 'string' } } } });
  });

  it('stay when the operation is chosen too', () => {
    const paths = {
      '/a': { get: responding({ $ref: pointer }) },
      '/orders': orders({ type: 'string' }),
    };

    expect(
      sliceDocument(withPaths(paths), [...getA, { method: 'post', path: '/orders' }]).paths,
    ).toEqual(paths);
  });

  it('stay when they point to a kept part of a chosen path', () => {
    const paths = {
      '/a': {
        parameters: [{ name: 'q', in: 'query' }],
        get: { parameters: [{ $ref: '#/paths/~1a/parameters/0' }] },
      },
    };

    expect(sliceDocument(withPaths(paths), getA).paths).toEqual(paths);
  });

  it('are treated the same when they point to another dropped root field', () => {
    const slice = sliceA(responding({ $ref: '#/x-schemas/Pet' }), {
      'x-schemas': { Pet: { type: 'string' } },
    });

    expect(slice.paths).toEqual({ '/a': { get: responding({ type: 'string' }) } });
  });

  it.each([
    ['itself', { items: { $ref: pointer } }],
    ['only itself', { $ref: pointer }],
  ])('make the document invalid when the target refers to %s', (_name, schema) => {
    const paths = { '/a': { get: responding({ $ref: pointer }) }, '/orders': orders(schema) };

    expect(errorOf(() => sliceDocument(withPaths(paths), getA))?.code).toBe('INVALID_SPEC');
  });
});

describe('slices that grow without end', () => {
  const doubling = (item: (index: number) => unknown) =>
    Object.fromEntries(
      Array.from({ length: 31 }, (_, index) => [index, index === 0 ? 'x' : item(index - 1)]),
    );
  const chain = Object.fromEntries(
    Array.from({ length: 50 }, (_, index) => [
      index,
      index === 49 ? {} : { $ref: `#/x-chain/${index + 1}` },
    ]),
  );

  it.each([
    [
      'YAML aliases that double 30 times',
      () => {
        const levels = Array.from(
          { length: 30 },
          (_, index) => `x-${index + 1}: &a${index + 1} [*a${index}, *a${index}]`,
        );
        return parseSpec(
          `openapi: 3.0.3\ninfo: {}\nx-0: &a0 [x]\n${levels.join('\n')}\npaths: { /a: { get: { x: *a30 } } }`,
        ).document;
      },
      'OUTPUT_TOO_LARGE',
    ],
    [
      'copies that double 30 times',
      () =>
        documentWith(
          { $ref: '#/x-copies/30' },
          {
            'x-copies': doubling((index) => [
              { $ref: `#/x-copies/${index}` },
              { $ref: `#/x-copies/${index}` },
            ]),
          },
        ),
      'OUTPUT_TOO_LARGE',
    ],
    [
      'JSON of 10,000 levels',
      () =>
        parseSpec(
          `{"openapi":"3.0.3","info":{},"paths":{"/a":{"get":{"x":${'['.repeat(10_000)}${']'.repeat(10_000)}}}}}`,
        ).document,
      'INVALID_SPEC',
    ],
    [
      'a chain of 100,000 references into dropped fields',
      () =>
        documentWith(
          { x: { $ref: '#/x-chain/0' } },
          {
            'x-chain': Array.from({ length: 100_000 }, (_, index) => ({
              $ref: `#/x-chain/${index + 1}`,
            })),
          },
        ),
      'INVALID_SPEC',
    ],
    [
      '200,000 references with one long pointer',
      () => {
        const name = 'n'.repeat(1_000_000);
        const item = { $ref: `#/x-chain/${name}` };
        return documentWith(
          { x: Array(200_000).fill(item) },
          { 'x-chain': { [name]: 'x'.repeat(50) } },
        );
      },
      'OUTPUT_TOO_LARGE',
    ],
    [
      '500,000 references through a chain of 49',
      () => documentWith({ x: Array(500_000).fill({ $ref: '#/x-chain/0' }) }, { 'x-chain': chain }),
      'OUTPUT_TOO_LARGE',
    ],
  ])('stop in under 1 second: %s', (_name, build, code) => {
    const document = build();
    const start = performance.now();

    expect(errorOf(() => sliceDocument(document, getA))?.code).toBe(code);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('stop early: 50 chosen paths that share one item with 350,000 fields', () => {
    const fields = Array.from({ length: 350_000 }, (_, index) => [`K${index.toString(36)}`, 0]);
    const paths = Array.from({ length: 50 }, (_, index) => [`/${index}`, { $ref: '#/x-item' }]);
    const document = documentWith(
      {},
      {
        paths: Object.fromEntries(paths),
        'x-item': Object.fromEntries([['get', {}], ...fields]),
      },
    );
    const selectors = paths.map(([path]) => ({ method: 'get' as const, path: String(path) }));

    const start = performance.now();
    expect(() => sliceDocument(document, selectors)).toThrow(
      expect.objectContaining({ code: 'OUTPUT_TOO_LARGE' }),
    );
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('copies 300,000 fields once at the end of 49 references with a field beside each', () => {
    const fields = Array.from({ length: 300_000 }, (_, index) => [index.toString(36), 0]);
    const links = Array.from({ length: 48 }, (_, index) => ({
      $ref: `#/x-chain/${index + 1}`,
      q: index,
    }));
    const document = documentWith(
      { $ref: '#/x-chain/0' },
      { 'x-chain': [...links, Object.fromEntries(fields)] },
    );

    const start = performance.now();
    const slice = sliceDocument(document, getA);
    expect(performance.now() - start).toBeLessThan(3000);
    expect(slice.paths).toEqual({ '/a': { get: { ...Object.fromEntries(fields), q: 0 } } });
  });

  it('stop in under 1 second: 50 chosen paths through 10 items with the same 40,000 fields', () => {
    const fields = Array.from({ length: 40_000 }, (_, index) => [`K${index.toString(36)}`, 0]);
    const items = Array.from({ length: 10 }, (_, index) =>
      Object.fromEntries([index < 9 ? ['$ref', `#/x-items/${index + 1}`] : ['get', {}], ...fields]),
    );
    const paths = Array.from({ length: 50 }, (_, index) => [`/${index}`, { $ref: '#/x-items/0' }]);
    const document = documentWith({}, { paths: Object.fromEntries(paths), 'x-items': items });
    const selectors = paths.map(([path]) => ({ method: 'get' as const, path: String(path) }));

    const start = performance.now();
    expect(() => sliceDocument(document, selectors)).toThrow(
      expect.objectContaining({ code: 'OUTPUT_TOO_LARGE' }),
    );
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('does not run out of memory when 10,000 list items share 1,000 security names', () => {
    const module = (name: string) => new URL(`../src/${name}.ts`, import.meta.url).href;
    const script = `
      import { parseSpec } from '${module('document')}';
      import { sliceDocument } from '${module('slice')}';
      const names = Array.from({ length: 1000 }, (_, index) => 'k' + index + ': []').join(', ');
      const list = Array(10_000).fill('*names').join(', ');
      const { document } = parseSpec(
        'openapi: 3.1.0\\ninfo: {}\\nx-names: &names {' + names + '}\\n' +
          'paths: { /a: { get: { security: [' + list + '] } } }',
      );
      try {
        sliceDocument(document, [{ method: 'get', path: '/a' }]);
      } catch (error) {
        console.log(error.code);
      }`;
    const options = ['--max-old-space-size=256', '--input-type=module', '--eval', script];
    const { stdout } = spawnSync(process.execPath, options, { encoding: 'utf8' });

    expect(stdout.trim()).toBe('OUTPUT_TOO_LARGE');
  });

  it('reads one long tag list once when the same operation is chosen 50 times', () => {
    const document = documentWith({ tags: Array(1_900_000).fill('a') }, { tags: [{ name: 'a' }] });

    const start = performance.now();
    expect(() => sliceDocument(document, Array(50).fill(getA[0]))).toThrow(
      expect.objectContaining({ code: 'OUTPUT_TOO_LARGE' }),
    );
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('follows 50,000 anchors and components in under 1 second', () => {
    const count = 50_000;
    const schemas = Object.fromEntries(
      Array.from({ length: count }, (_, index) => [`S${index}`, { $anchor: `a${index}` }]),
    );
    const refs = Array.from({ length: count }, (_, index) => ({ $ref: `#a${index}` }));
    const start = performance.now();
    const slice = sliceA(responding({ anyOf: refs }), { components: { schemas } });

    expect(schemaNames(slice)).toHaveLength(count);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
