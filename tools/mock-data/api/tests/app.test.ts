import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '#/index.ts';

describe('Mock Data API', () => {
  it('returns its health', async () => {
    const response = await request(app).get('/api/tools/mock-data/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', service: 'mock-data' });
  });
});
