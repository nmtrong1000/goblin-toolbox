import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

describe('Document To Markdown API', () => {
  it('returns its health', async () => {
    const response = await request(app).get('/api/tools/document-to-markdown/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'document-to-markdown' });
  });
});
