import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '#/index.ts';

const path = '/api/tools/validator';
const send = (body: object) => request(app).post(path).send(body);
const json = (schema: unknown, document: unknown) => ({
  kind: 'json-schema',
  schema: JSON.stringify(schema),
  document: JSON.stringify(document),
});
const text = (length: number) => `"${'a'.repeat(length - 2)}"`;

function captureOutput() {
  const lines: string[] = [];
  const keep = (...parts: unknown[]) => {
    lines.push(parts.map(String).join(' '));
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(keep);
  vi.spyOn(process.stderr, 'write').mockImplementation(keep);
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation(keep);
  }
  return lines;
}

function checkEvent(lines: string[]) {
  return lines
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line))
    .find((line) => line.event === 'validator_check');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/tools/validator', () => {
  it('returns the errors of a wrong document with 200', async () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' }, age: { type: 'integer' } },
      required: ['name'],
    };
    const response = await send(json(schema, { age: 'secret-value' }));

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      valid: false,
      errorCount: 2,
      errors: [
        { path: '', rule: 'required', message: 'Must have the property "name".' },
        { path: '/age', rule: 'type', message: 'Must be of type integer.' },
      ],
    });
  });

  it('checks an OpenAPI document', async () => {
    const document = 'openapi: 3.1.0\ninfo: { title: A, version: "1" }\npaths: {}\n';
    const response = await send({ kind: 'openapi', document });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ valid: true, errorCount: 0, errors: [] });
  });

  it('checks a document of 2,000,000 characters', async () => {
    const response = await send({ kind: 'json-schema', schema: '{}', document: text(2_000_000) });

    expect(response.status).toBe(200);
    expect(response.body.valid).toBe(true);
  });

  it.each([
    ['a document that is too long', { schema: '{}', document: text(2_000_001) }, 'document'],
    ['a schema that is too long', { schema: text(500_001), document: '1' }, 'schema'],
    ['an unknown kind', { kind: 'secret-value', document: '1' }, 'kind'],
    ['no schema', { document: '1' }, 'schema'],
    ['a schema for openapi', { kind: 'openapi', document: '1', schema: 'secret-value' }, 'body'],
  ])('rejects %s', async (_case, body, field) => {
    const response = await send({ kind: 'json-schema', ...body });

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(`The request is invalid. ${field}: `);
    expect(response.body.message).not.toContain('secret-value');
  });

  it('rejects a schema that is not a JSON Schema and names the place', async () => {
    const response = await send(json({ type: 'nothing' }, 1));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_SCHEMA');
    expect(response.body.message).toContain('/type: ');
  });

  it('stops a slow pattern after 10 seconds and answers the next request', async () => {
    const startedAt = performance.now();
    const failed = await send(json({ pattern: '^(a+)+$' }, `${'a'.repeat(60)}!`));

    expect(failed.status).toBe(422);
    expect(failed.body.code).toBe('CHECK_FAILED');
    expect(performance.now() - startedAt).toBeGreaterThan(9_900);
    expect((await send(json({ type: 'string' }, 'a'))).status).toBe(200);
  }, 30_000);

  it('fails for a document nested too deeply and answers the next request', async () => {
    const document = `${'['.repeat(100_000)}${']'.repeat(100_000)}`;
    const schema = '{"items":{"$ref":"#"}}';
    const failed = await send({ kind: 'json-schema', schema, document });

    expect(failed.status).toBe(422);
    expect(failed.body.code).toBe('CHECK_FAILED');
    expect((await send({ kind: 'json-schema', schema, document: '[]' })).status).toBe(200);
  });
});

describe('privacy', () => {
  it.each([
    [200, { kind: 'json-schema', schema: '{"type":"object"}', document: '"PRIVATE-MARKER"' }, 1],
    [200, json({ title: 'PRIVATE-MARKER', enum: ['PRIVATE-MARKER'] }, 1), 1],
    [200, { kind: 'openapi', document: 'a: "PRIVATE-MARKER" b\n' }, 1],
    [200, { kind: 'openapi', document: '? { a: PRIVATE-MARKER }\n: !PRIVATE-MARKER b\n' }, 1],
    [400, { kind: 'json-schema', schema: '{ "title": PRIVATE-MARKER }', document: '1' }],
    [400, json({ $ref: '#/$defs/PRIVATE-MARKER' }, 1)],
    [400, json({ pattern: '(PRIVATE-MARKER' }, 1)],
    [422, json({ $ref: '#', title: 'PRIVATE-MARKER' }, 'PRIVATE-MARKER')],
  ])('logs metadata only, status %i of %o', async (status, body, errorCount?: number) => {
    const lines = captureOutput();
    const response = await send(body);

    expect(response.status).toBe(status);
    expect(checkEvent(lines)).toEqual({
      level: 'info',
      event: 'validator_check',
      requestId: response.headers['x-request-id'],
      kind: body.kind,
      documentCharacters: body.document.length,
      schemaCharacters: 'schema' in body ? body.schema.length : 0,
      ...(errorCount === undefined ? {} : { errorCount }),
      durationMs: expect.any(Number),
      status,
    });
    expect(lines.join('\n')).not.toContain('PRIVATE-MARKER');
  });

  it('sends and stores nothing', async () => {
    const calls = [
      vi.spyOn(globalThis, 'fetch'),
      vi.spyOn(fs, 'writeFile'),
      vi.spyOn(fs, 'writeFileSync'),
      vi.spyOn(fs, 'appendFile'),
      vi.spyOn(fs, 'appendFileSync'),
      vi.spyOn(fs, 'createWriteStream'),
      vi.spyOn(fs.promises, 'writeFile'),
      vi.spyOn(fs.promises, 'appendFile'),
    ];
    const reference = { $ref: 'https://example.com/schema.json' };
    const openapi = { kind: 'openapi', document: 'openapi: 3.1.0\nx-a: PRIVATE-MARKER\n' };
    expect((await send(json({ title: 'PRIVATE-MARKER' }, 'PRIVATE-MARKER'))).status).toBe(200);
    expect((await send(openapi)).status).toBe(200);
    expect((await send(json(reference, 'a'))).status).toBe(400);
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });

  it('has no storage package', async () => {
    const dependencies = async (part: string) => {
      const file = new URL(`../../${part}/package.json`, import.meta.url);
      return Object.keys(JSON.parse(await readFile(file, 'utf8')).dependencies).sort();
    };
    expect([await dependencies('api'), await dependencies('shared')]).toEqual([
      ['@goblin/server-kit', '@goblin/tool-validator-shared', 'express'],
      ['@cfworker/json-schema', 'jsonc-parser', 'yaml', 'zod'],
    ]);
  });
});
