import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { del, list, put } from '@vercel/blob';
import service from '#/index.ts';
import markdownToPdfRouter from '#/routes/tool.ts';
import { renderPdf } from '#/integrations/pdfRenderer.ts';
import { defaultOptions } from '@goblin/tool-markdown-to-pdf-shared/options';
import { createApp } from '@goblin/server-kit';

vi.mock('@vercel/blob', () => ({
  del: vi.fn(),
  list: vi.fn(),
  put: vi.fn(),
}));

vi.mock('#/integrations/pdfRenderer.ts', () => ({ renderPdf: vi.fn() }));

const app = express();
app.use(express.json());
app.use('/', markdownToPdfRouter);

describe('Markdown to PDF API pipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(renderPdf).mockResolvedValue(Uint8Array.from([37, 80, 68, 70]));
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never);
    vi.mocked(put).mockResolvedValue({ url: 'https://blob.example/random.pdf' } as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('says how long to wait and creates nothing when the client is over the limit', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('fetch', async () => new Response(null, { status: 429 }));
    const response = await request(service)
      .post('/api/tools/markdown-to-pdf')
      .set('x-real-ip', '203.0.113.7')
      .send({ markdown: '# Hello', options: defaultOptions });

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('60');
    expect(response.body).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Wait 60 seconds, then send the same request again.',
      retryAfterSeconds: 60,
    });
    expect(renderPdf).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('renders, stores, and returns an expiring URL', async () => {
    const response = await request(app)
      .post('/')
      .send({ markdown: '# Hello', options: defaultOptions });

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.url).toBe('https://blob.example/random.pdf');
    expect(response.body.expiresAt).toBeTruthy();
    expect(renderPdf).toHaveBeenCalledWith('# Hello', defaultOptions);
    expect(put).toHaveBeenCalledWith(
      expect.stringMatching(/^markdown-to-pdf\/.+\.pdf$/),
      expect.any(Buffer),
      {
        access: 'public',
        contentType: 'application/pdf',
        addRandomSuffix: false,
      },
    );
  });

  it('logs the render with the request id the server sent back', async () => {
    const kitApp = createApp({
      slug: 'markdown-to-pdf',
      routes: [{ path: '/', router: markdownToPdfRouter }],
    });
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const response = await request(kitApp)
      .post('/')
      .send({ markdown: '# Hello', options: defaultOptions });
    const lines = write.mock.calls.map(([chunk]) => String(chunk));
    write.mockRestore();

    const render = lines
      .map((line) => JSON.parse(line))
      .find((entry) => entry.event === 'markdown_to_pdf_render');
    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(render.requestId).toBe(response.headers['x-request-id']);
  });

  it.each([
    ['a missing option', { pageSize: undefined }, 'options.pageSize'],
    ['a wrong enum value', { pageSize: 'A9' }, 'options.pageSize'],
    ['an unknown option', { secretName: 'SECRET_VALUE' }, 'options'],
    [
      'a bad colour',
      { colors: { ...defaultOptions.colors, link: 'SECRET_VALUE' } },
      'options.colors.link',
    ],
  ])('names the path of %s without request content', async (_case, change, field) => {
    const response = await request(app)
      .post('/')
      .send({ markdown: '# Hello', options: { ...defaultOptions, ...change } });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
    expect(response.body.message).toContain(` ${field}: `);
    expect(response.body.message).not.toMatch(/A9|SECRET|secretName/);
    expect(renderPdf).not.toHaveBeenCalled();
  });

  it('names markdown when the preview request has none', async () => {
    const response = await request(app).post('/preview').send({});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: 'INVALID_REQUEST',
      message: 'The request is invalid. markdown: Invalid input: expected string.',
    });
  });

  it('paginates cleanup and deletes only files older than one hour', async () => {
    const oldBlob = {
      url: 'https://blob.example/old.pdf',
      uploadedAt: new Date(Date.now() - 3_600_001),
    };
    vi.mocked(list)
      .mockResolvedValueOnce({ blobs: [oldBlob], hasMore: true, cursor: 'next' } as never)
      .mockResolvedValueOnce({
        blobs: [{ url: 'https://blob.example/new.pdf', uploadedAt: new Date() }],
        hasMore: false,
      } as never);

    const response = await request(app)
      .post('/')
      .send({ markdown: '# Hello', options: defaultOptions });

    expect(response.status).toBe(200);
    expect(list).toHaveBeenCalledTimes(2);
    expect(del).toHaveBeenCalledWith([oldBlob.url]);
  });
});
