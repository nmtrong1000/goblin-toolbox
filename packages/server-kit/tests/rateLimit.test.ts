/* NODE_ENV is set to production because the SDK checks nothing outside it. */
import { Router } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '#/index.ts';

const clientIp = '203.0.113.7';
const refused = {
  code: 'RATE_LIMITED',
  message: 'Too many requests. Wait 60 seconds, then send the same request again.',
  retryAfterSeconds: 60,
};

const handler = vi.fn();
const tool = Router();
tool.post('/echo', (request, response) => {
  handler();
  response.json(request.body);
});
const upload = Router();
upload.post('/', (_request, response) => {
  handler();
  response.json({});
});
const cron = Router();
cron.get('/', (_request, response) => {
  response.json({ status: 'ok' });
});
const app = createApp({
  slug: 'sample',
  routes: [
    { path: '/api/tools/sample/upload', router: upload, binaryBodyLimit: 4 },
    { path: '/api/tools/sample', router: tool },
    { path: '/api/cron/sample-job', router: cron },
  ],
});

const checkAnswers = (status: number) =>
  vi.fn<typeof fetch>(async () => new Response(null, { status }));
const never: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
  });
const echo = () =>
  request(app).post('/api/tools/sample/echo').set('x-real-ip', clientIp).send({ value: 1 });

describe('rate limit', () => {
  const logged: string[] = [];

  beforeEach(() => {
    logged.length = 0;
    handler.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    const record = (chunk: unknown) => {
      logged.push(String(chunk));
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(record);
    vi.spyOn(process.stderr, 'write').mockImplementation(record);
    vi.spyOn(console, 'warn').mockImplementation(record);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('refuses a request over the limit and says how long to wait', async () => {
    vi.stubGlobal('fetch', checkAnswers(429));
    const response = await echo();

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('60');
    expect(response.body).toEqual(refused);
    expect(handler).not.toHaveBeenCalled();
    expect(logged.map((line) => JSON.parse(line).status)).toEqual([429]);
    expect(logged.join('')).not.toContain(clientIp);
  });

  it('counts a malformed body too', async () => {
    vi.stubGlobal('fetch', checkAnswers(429));
    const response = await request(app)
      .post('/api/tools/sample/echo')
      .set('x-real-ip', clientIp)
      .set('content-type', 'application/json')
      .send('{bad');

    expect(response.status).toBe(429);
    expect(response.body).toEqual(refused);
  });

  it('refuses a file before it reads the body', async () => {
    vi.stubGlobal('fetch', checkAnswers(429));
    const response = await request(app)
      .post('/api/tools/sample/upload')
      .set('x-real-ip', clientIp)
      .set('content-type', 'image/png')
      .send(Buffer.alloc(5));

    expect(response.status).toBe(429);
    expect(response.body).toEqual(refused);
    expect(handler).not.toHaveBeenCalled();
  });

  it('checks each request once, with one rule for all tools', async () => {
    const check = checkAnswers(204);
    vi.stubGlobal('fetch', check);
    const response = await echo().set('x-large', 'a'.repeat(8000));
    const [url, init] = check.mock.calls[0] ?? [];
    const sent = [...new Headers(init?.headers)].flat().join(' ');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ value: 1 });
    expect(check).toHaveBeenCalledTimes(1);
    expect(String(url)).toMatch(/\/rate-limit-api\/tool-api$/);
    expect(sent).toContain(clientIp);
    expect(sent).not.toContain('x-large');
  });

  it.each(['/api/tools/sample/health', '/api/cron/sample-job'])(
    'does not count %s',
    async (path) => {
      const check = checkAnswers(429);
      vi.stubGlobal('fetch', check);
      const response = await request(app).get(path).set('x-real-ip', clientIp);

      expect(response.status).toBe(200);
      expect(check).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['throws', () => Promise.reject(new TypeError(`fetch failed for ${clientIp}`))],
    ['never answers', never],
    ['answers 500', checkAnswers(500)],
    ['is blocked by the firewall', checkAnswers(403)],
    ['finds no rule', checkAnswers(404)],
  ])('lets the request through and logs one line when the check %s', async (_case, check) => {
    vi.stubGlobal('fetch', check);
    const response = await echo();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ value: 1 });
    expect(logged.filter((line) => /rate.?limit/i.test(line))).toHaveLength(1);
    expect(logged.join('')).not.toContain(clientIp);
  });
});
