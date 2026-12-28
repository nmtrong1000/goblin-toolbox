import request from 'supertest';
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generate } from '@goblin/tool-mock-data-shared/generate';
import { toOutputFile } from '@goblin/tool-mock-data-shared/output';
import { newColumn, sampleRequest } from '@goblin/tool-mock-data-shared/sample';
import type { MockDataRequest, Output } from '@goblin/tool-mock-data-shared/schema';
import app from '#/index.ts';

const path = '/api/tools/mock-data';
const body = (output: Output, seed = 11): MockDataRequest => ({
  ...sampleRequest('vi'),
  options: { seed, locale: 'vi' },
  output,
});
const binary = (
  response: request.Response,
  callback: (error: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
};

describe('POST /api/tools/mock-data', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('says how long to wait when the client is over the limit', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('fetch', async () => new Response(null, { status: 429 }));
    const response = await request(app)
      .post(path)
      .set('x-real-ip', '203.0.113.7')
      .send(body({ format: 'json' }));

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('60');
    expect(response.headers['content-disposition']).toBeUndefined();
    expect(response.body).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Wait 60 seconds, then send the same request again.',
      retryAfterSeconds: 60,
    });
  });

  it.each([
    [{ format: 'json' }, 'application/json', 'mock-data.json'],
    [{ format: 'xml', columns: 'elements' }, 'application/xml', 'mock-data.xml'],
    [{ format: 'sql', dialect: 'mssql' }, 'application/sql', 'mock-data.mssql.sql'],
  ] as const)('returns %o as a file', async (output, type, fileName) => {
    const response = await request(app).post(path).send(body(output));

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain(type);
    expect(response.headers['content-disposition']).toBe(`attachment; filename="${fileName}"`);
    expect(response.headers['cache-control']).toBe('no-store');
    const expected = toOutputFile(generate(body(output)), output).body;
    const text = output.format === 'json' ? JSON.stringify(response.body) : response.text;
    expect(text).toBe(expected);
  });

  it('returns CSV files as a zip', async () => {
    const response = await request(app)
      .post(path)
      .send(body({ format: 'csv' }))
      .buffer(true)
      .parse(binary);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/zip');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="mock-data.csv.zip"',
    );
    expect(Object.keys(unzipSync(new Uint8Array(response.body)))).toEqual([
      'users.csv',
      'products.csv',
      'orders.csv',
    ]);
  });

  it('returns the same file for the same seed and sends no seed header', async () => {
    const first = await request(app)
      .post(path)
      .send(body({ format: 'json' }, 99));
    const again = await request(app)
      .post(path)
      .send(body({ format: 'json' }, 99));

    expect(again.body).toEqual(first.body);
    expect(first.headers['x-mock-data-seed']).toBeUndefined();
  });

  it('logs metadata only', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    await request(app)
      .post(path)
      .send(body({ format: 'json' }));
    const lines = write.mock.calls.map(([line]) => String(line));
    write.mockRestore();
    const event = lines
      .map((line) => JSON.parse(line))
      .find((line) => line.event === 'mock_data_generate');
    expect(Object.keys(event).sort()).toEqual(
      [
        'bytes',
        'cells',
        'durationMs',
        'event',
        'format',
        'level',
        'requestId',
        'rows',
        'status',
      ].sort(),
    );
    expect(lines.join('')).not.toContain('full_name');
  });

  it('rejects a body that does not match the schema', async () => {
    const response = await request(app)
      .post(path)
      .send({ schema: { tables: [] } });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it.each([
    ['a missing field', { nullable: undefined }, '.nullable'],
    ['a wrong type', { nullPercent: 'SECRET_VALUE' }, '.nullPercent'],
    ['an unknown field', { secretName: 'SECRET_VALUE' }, ''],
    ['a wrong enum value', { type: { kind: 'SECRET_VALUE' } }, '.type.kind'],
    ['a bad name', { name: 'SECRET VALUE' }, '.name'],
  ])('names the path of %s without request content', async (_case, change, field) => {
    const valid = body({ format: 'json' });
    const [table] = valid.schema.tables;
    const column = { ...table.columns[0], ...change };
    const response = await request(app)
      .post(path)
      .send({ ...valid, schema: { tables: [{ ...table, columns: [column] }] } });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(`schema.tables[0].columns[0]${field}: `);
    expect(response.body.message).not.toContain('SECRET');
    expect(response.body.message).not.toContain('secretName');
  });

  it('names the body when it is a JSON array', async () => {
    const response = await request(app).post(path).send(['SECRET_VALUE']);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain('body: ');
    expect(response.body.message).not.toContain('SECRET');
  });

  it('rejects a schema with issues and names the first one', async () => {
    const invalid = body({ format: 'json' });
    invalid.schema.tables[2].columns[1] = newColumn('user_id', {
      kind: 'foreignKey',
      table: 'nobody',
    });
    const response = await request(app).post(path).send(invalid);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INVALID_SCHEMA');
    expect(response.body.message).toContain('Table "orders", column "user_id"');
  });

  it('rejects more than 100,000 cells', async () => {
    const large = body({ format: 'json' });
    large.schema.tables[0].rows = { mode: 'fixed', count: 20_000 };
    const response = await request(app).post(path).send(large);

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('TOO_MANY_CELLS');
  });

  it('rejects unique columns that run out of values', async () => {
    const exhausted = body({ format: 'json' });
    exhausted.schema.tables[2].columns.push(
      newColumn('code', { kind: 'constant', value: 'x' }, { unique: true }),
    );
    const response = await request(app).post(path).send(exhausted);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('UNIQUE_EXHAUSTED');
  });

  it('rejects output over 4,400,000 bytes', async () => {
    const wordy: MockDataRequest = {
      schema: {
        tables: [
          {
            name: 'notes',
            rows: { mode: 'fixed', count: 25_000 },
            columns: [
              newColumn('id', { kind: 'primaryKey', strategy: 'increment', start: 1 }),
              newColumn('a', { kind: 'paragraph' }),
              newColumn('b', { kind: 'paragraph' }),
              newColumn('c', { kind: 'paragraph' }),
            ],
          },
        ],
      },
      options: { seed: 1, locale: 'en' },
      output: { format: 'xml', columns: 'elements' },
    };
    const response = await request(app).post(path).send(wordy);

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('OUTPUT_TOO_LARGE');
  });
});
