import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '#/index.ts';

describe('rate limit', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(['list', 'slice'])('says how long to wait on /%s', async (route) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('fetch', async () => new Response(null, { status: 429 }));
    const response = await request(app)
      .post(`/api/tools/openapi-slicer/${route}`)
      .set('x-real-ip', '203.0.113.7')
      .send({});

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('60');
    expect(response.body).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Wait 60 seconds, then send the same request again.',
      retryAfterSeconds: 60,
    });
  });
});
