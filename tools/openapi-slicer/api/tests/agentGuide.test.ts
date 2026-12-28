import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

const path = '/api/tools/openapi-slicer';
const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(guide)?.[1] ?? 'null');

describe('agent guide example', () => {
  it('is accepted by /slice', async () => {
    const response = await request(app).post(`${path}/slice`).send(example).buffer(true);

    expect(response.status, response.text).toBe(200);
    expect(response.text).toContain('operationId: getPet');
  });

  it('is accepted by /list with only its spec', async () => {
    const response = await request(app).post(`${path}/list`).send({ spec: example.spec });

    expect(response.status, response.text).toBe(200);
    expect(response.text).toBe('GET\t/pets/{id}\tgetPet\n');
  });

  it('has the same fields as the bodies in the Run commands', () => {
    const [list, slice] = [...guide.matchAll(/'([^']*\{spec: \$spec[^']*\})' >/g)].map(
      ([, body]) => body,
    );

    expect(list).toBe('{spec: $spec}');
    expect(slice.replace(/operations: \[.*\]/, 'operations: []')).toMatch(
      /\{spec: \$spec, operations: \[\], output: "yaml"\}$/,
    );
    expect(slice).toContain('{method: .[0], path: .[1]}');
  });
});
