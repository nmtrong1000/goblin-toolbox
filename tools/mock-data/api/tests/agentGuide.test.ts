import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

const path = '/api/tools/mock-data';
const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(guide)?.[1] ?? 'null');

describe('agent guide example', () => {
  it('is accepted by the API', async () => {
    const response = await request(app).post(path).send(example);

    expect(response.status, response.body.message).toBe(200);
    expect(response.body.users).toHaveLength(3);
  });

  it('is rejected with an unknown output format', async () => {
    const response = await request(app)
      .post(path)
      .send({ ...example, output: { format: 'yaml' } });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });
});
