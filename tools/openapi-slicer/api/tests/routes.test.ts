/*
 * The outbound and file watches run in every test. Supertest itself calls the app over http on
 * 127.0.0.1, so that is the only host allowed. syncBuiltinESMExports makes the watches also catch
 * code that imports a function by its name. The watches are restored one by one, because
 * vi.restoreAllMocks would also undo the mock of the slice module.
 */
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import { Socket } from 'node:net';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { parseSpec } from '@goblin/tool-openapi-slicer-shared/document';
import { limits } from '@goblin/tool-openapi-slicer-shared/limits';
import { sliceDocument } from '@goblin/tool-openapi-slicer-shared/slice';
import app from '#/index.ts';

vi.mock('@goblin/tool-openapi-slicer-shared/slice', { spy: true });

const petstore = await readFile(
  new URL('../../shared/tests/fixtures/petstoreSmall.yaml', import.meta.url),
  'utf8',
);
const getPet = [{ operationId: 'getPet' }];
const post = (route: string, body: string | object) =>
  request(app)
    .post(`/api/tools/openapi-slicer/${route}`)
    .set('content-type', 'application/json')
    .send(body)
    .buffer(true);
const specWith = (operation: object, path = '/a', title = 'a') =>
  JSON.stringify({
    openapi: '3.1.0',
    info: { title, version: '1' },
    paths: { [path]: { get: operation } },
  });
const aliases = (text: string) =>
  [
    'openapi: 3.0.3',
    'info: { title: a, version: "1" }',
    'paths:',
    `  /0: &item { get: { summary: ${text.repeat(100_000 / text.length)} } }`,
    ...Array.from({ length: 49 }, (_, index) => `  /${index + 1}: *item`),
  ].join('\n');
const allPaths = Array.from({ length: 50 }, (_, index) => ({ method: 'get', path: `/${index}` }));

let writes: MockInstance[];
let logs: MockInstance[];
let httpRequest: MockInstance<typeof http.request>;
let connect: MockInstance;
let otherRequests: MockInstance[];

const logText = () => logs.flatMap(({ mock }) => mock.calls.flat().map(String)).join('');
const events = () =>
  logText()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter(({ event }) => event !== undefined);

beforeEach(() => {
  logs = [
    vi.spyOn(process.stdout, 'write').mockReturnValue(true),
    vi.spyOn(process.stderr, 'write').mockReturnValue(true),
    ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((name) =>
      vi.spyOn(console, name).mockReturnValue(undefined),
    ),
  ];
  writes = [
    ...(
      [
        'writeFile',
        'writeFileSync',
        'appendFile',
        'appendFileSync',
        'createWriteStream',
        'write',
        'writeSync',
        'mkdir',
        'mkdirSync',
      ] as const
    ).map((name) => vi.spyOn(fs, name)),
    ...(['writeFile', 'appendFile', 'open', 'mkdir'] as const).map((name) =>
      vi.spyOn(fs.promises, name),
    ),
  ];
  httpRequest = vi.spyOn(http, 'request');
  connect = vi.spyOn(Socket.prototype, 'connect');
  otherRequests = [vi.spyOn(globalThis, 'fetch'), vi.spyOn(https, 'request')];
  syncBuiltinESMExports();
});

afterEach(() => {
  const targets = httpRequest.mock.calls.map(([target]) => target);
  const connections = connect.mock.calls.length;
  const unwanted = [...writes, ...otherRequests].flatMap(({ mock }) => mock.calls);
  for (const watch of [...logs, ...writes, ...otherRequests, httpRequest, connect]) {
    watch.mockRestore();
  }
  syncBuiltinESMExports();

  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) expect(target).toMatchObject({ host: '127.0.0.1' });
  expect(connections).toBeLessThanOrEqual(targets.length);
  expect(unwanted).toEqual([]);
});

describe('POST /list', () => {
  it('returns one line per operation in the order of the document', async () => {
    const response = await post('list', { spec: petstore });

    expect(response.status, response.text).toBe(200);
    expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).toBe(
      'GET\t/pets\tlistPets\tList pets\n' +
        'GET\t/pets/{id}\tgetPet\tGet one pet\n' +
        'POST\t/orders\tcreateOrder\tCreate an order\n',
    );
  });
});

describe('POST /slice', () => {
  it('returns one operation and only the schemas it refers to', async () => {
    const response = await post('slice', { spec: petstore, operations: getPet, output: 'json' });

    expect(response.status, response.text).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(Object.keys(response.body.paths)).toEqual(['/pets/{id}']);
    expect(Object.keys(response.body.components.schemas)).toEqual(['Pet', 'Category', 'Error']);
  });

  it('keeps the format of the input when output is missing', async () => {
    const yaml = await post('slice', { spec: petstore, operations: getPet });
    const json = await post('slice', { spec: petstore, operations: getPet, output: 'json' });
    const fromJson = await post('slice', { spec: json.text, operations: getPet });

    expect(yaml.headers['content-type']).toBe('application/yaml; charset=utf-8');
    expect(json.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(parseSpec(yaml.text)).toEqual({ format: 'yaml', document: JSON.parse(json.text) });
    expect(fromJson.text).toBe(json.text);
  });

  it('leaves a reference to a URL as it is and does not download it', async () => {
    const schema = { $ref: 'https://example.com/schemas/pet.json' };
    const responses = { 200: { description: 'OK', content: { 'application/json': { schema } } } };
    const response = await post('slice', {
      spec: specWith({ responses }),
      operations: [{ method: 'GET', path: '/a' }],
    });

    expect(response.status, response.text).toBe(200);
    expect(response.body.paths['/a'].get.responses).toEqual(responses);
  });

  it('names the position of an unknown operation, not its name', async () => {
    const operations = [{ operationId: 'getPet' }, { operationId: 'secretOp' }];
    const response = await post('slice', { spec: petstore, operations });

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('OPERATION_NOT_FOUND');
    expect(response.body.message).toContain('operations[1]');
    expect(response.text).not.toContain('secretOp');
  });
});

describe('limits', () => {
  it.each([
    [limits.specLength, 200],
    [limits.specLength + 1, 400],
  ])('answers a spec of %i characters with %i', async (length, status) => {
    const spec = `${petstore}#`.padEnd(length, 'x');
    const list = await post('list', { spec });
    const slice = await post('slice', { spec, operations: getPet });

    expect([list.status, slice.status]).toEqual([status, status]);
    if (status === 400) {
      expect([list.body.code, slice.body.code]).toEqual(['INVALID_REQUEST', 'INVALID_REQUEST']);
      expect(list.body.message).toMatch(/ spec: .*[^.]\.$/);
    }
  });

  it.each([
    [0, 400],
    [1, 200],
    [50, 200],
    [51, 400],
  ])('answers %i operations with %i', async (count, status) => {
    const operations = Array.from({ length: count }, () => ({ operationId: 'getPet' }));
    const response = await post('slice', { spec: petstore, operations, output: 'json' });

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(status === 400 ? 'INVALID_REQUEST' : undefined);
  });
});

describe('invalid requests', () => {
  const valid = { spec: petstore, operations: getPet };

  it.each<[string, string, object, string]>([
    ['an unknown field in /list', 'list', { spec: petstore, SECRET: 1 }, 'body'],
    ['an unknown field in /slice', 'slice', { ...valid, SECRET: 1 }, 'body'],
    ['a missing spec', 'list', {}, 'spec'],
    ['a spec that is not text', 'list', { spec: ['SECRET'] }, 'spec'],
    ['a wrong output', 'slice', { ...valid, output: 'SECRET' }, 'output'],
    ['an array body in /list', 'list', ['SECRET'], 'body'],
    ['an array body in /slice', 'slice', ['SECRET'], 'body'],
    [
      'a wrong method',
      'slice',
      { ...valid, operations: [...getPet, { method: 'SECRET', path: '/SECRET' }] },
      'operations[1]',
    ],
    [
      'an item with both forms',
      'slice',
      { ...valid, operations: [{ method: 'get', path: '/SECRET', operationId: 'SECRET' }] },
      'operations[0]',
    ],
  ])('names the place of %s without request text', async (_name, route, body, place) => {
    const response = await post(route, body);

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(`The request is invalid. ${place}`);
    expect(response.text).not.toMatch(/SECRET/i);
  });
});

describe('privacy', () => {
  const marker = 'PRIVATE-MARKER';
  const spec = specWith({ operationId: marker, summary: marker }, `/${marker}`, marker);
  const chosen = [{ operationId: marker }];
  const listKeys = ['format', 'inputBytes', 'operations', 'outputBytes'];

  it.each<[string, string, object, string, number, string[]]>([
    ['a list', 'list', { spec }, 'ok', 200, listKeys],
    ['a slice', 'slice', { spec, operations: chosen }, 'ok', 200, [...listKeys, 'chosen']],
    [
      'a slice by path',
      'slice',
      { spec, operations: [{ method: 'get', path: `/${marker}` }], output: 'yaml' },
      'ok',
      200,
      [...listKeys, 'chosen'],
    ],
    ['plain text', 'list', { spec: marker }, 'INVALID_SPEC', 400, ['inputBytes']],
    [
      'broken YAML',
      'slice',
      { spec: `${marker}: [\n${marker}`, operations: chosen },
      'INVALID_SPEC',
      400,
      ['inputBytes', 'chosen'],
    ],
    [
      'Swagger 2.0',
      'slice',
      { spec: `swagger: '2.0'\ninfo: { title: ${marker} }`, operations: chosen },
      'INVALID_SPEC',
      400,
      ['inputBytes', 'chosen'],
    ],
    [
      'an unknown operation',
      'slice',
      { spec: petstore, operations: chosen },
      'OPERATION_NOT_FOUND',
      400,
      ['format', 'inputBytes', 'operations', 'chosen'],
    ],
    [
      'a list that is too large',
      'list',
      { spec: aliases(`${marker}--`) },
      'OUTPUT_TOO_LARGE',
      413,
      ['format', 'inputBytes', 'operations'],
    ],
    [
      'a slice that is too large',
      'slice',
      { spec: aliases(`${marker}--`), operations: allPaths },
      'OUTPUT_TOO_LARGE',
      413,
      ['format', 'inputBytes', 'operations', 'chosen'],
    ],
    ['a wrong list request', 'list', { spec, [marker]: marker }, 'INVALID_REQUEST', 400, []],
    ['a wrong slice request', 'slice', { spec, output: marker }, 'INVALID_REQUEST', 400, []],
  ])('logs only metadata for %s', async (_name, route, body, outcome, status, keys) => {
    const response = await post(route, body);
    await vi.waitFor(() => expect(logText()).toContain('"path":'));

    expect(response.status, response.text).toBe(status);
    if (status !== 200) {
      expect(response.body.code).toBe(outcome);
      expect(response.text).not.toContain(marker);
    }
    expect(logText()).not.toContain(marker);
    expect(events()).toEqual([
      expect.objectContaining({
        level: 'info',
        event: `openapi_slicer_${route}`,
        requestId: response.headers['x-request-id'],
        outcome,
        status,
      }),
    ]);
    const always = ['level', 'event', 'requestId', 'outcome', 'status', 'durationMs'];
    expect(Object.keys(events()[0]).sort()).toEqual([...always, ...keys].sort());
  });

  it('logs the sizes and counts', async () => {
    const response = await post('slice', { spec: petstore, operations: getPet, output: 'json' });

    expect(events()).toEqual([
      expect.objectContaining({
        inputBytes: Buffer.byteLength(petstore),
        operations: 3,
        chosen: 1,
        outputBytes: Buffer.byteLength(response.text),
        format: 'json',
      }),
    ]);
  });

  it('hides the message of an unexpected error', async () => {
    vi.mocked(sliceDocument).mockImplementationOnce(() => {
      throw new TypeError(marker);
    });
    const response = await post('slice', { spec, operations: chosen });
    await vi.waitFor(() => expect(logText()).toContain('"path":'));

    expect(response.status).toBe(500);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('INTERNAL_ERROR');
    expect(response.text).not.toContain(marker);
    expect(logText()).toContain('TypeError');
    expect(logText()).not.toContain(marker);
    expect(events()).toEqual([
      expect.objectContaining({ outcome: 'INTERNAL_ERROR', status: 500, operations: 1 }),
    ]);
  });

  it.each([
    ['a body that is not JSON', `{"spec": ${marker}`, 400, 'INVALID_REQUEST'],
    [
      'a body over 4.49 MB',
      JSON.stringify({ spec: marker.padEnd(3_000_000, '"') }),
      413,
      'PAYLOAD_TOO_LARGE',
    ],
  ])('does not log %s', async (_name, body, status, code) => {
    const response = await post('list', body);

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(response.text).not.toContain(marker);
    expect(logText()).not.toContain(marker);
  });
});
