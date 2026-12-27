import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

const guide = await readFile(new URL('../../docs/AGENT_GUIDE.md', import.meta.url), 'utf8');
const example = JSON.parse(/## Example[\s\S]*?```json\n([\s\S]*?)```/.exec(guide)?.[1] ?? 'null');

describe('agent guide example', () => {
  it('gets the answer that the guide describes', async () => {
    const response = await request(app).post('/api/tools/validator').send(example);

    expect(response.status, response.body.message).toBe(200);
    expect(response.body).toMatchObject({
      valid: false,
      errorCount: 2,
      errors: [
        { path: '', rule: 'required' },
        { path: '/age', rule: 'type' },
      ],
    });
    expect(guide).toContain('`valid: false` and `errorCount: 2`');
  });
});
