import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, postFile, postJson } from '#/api/requestJson.ts';

function respondWith(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ApiError);
  return (error as ApiError).code;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('postJson', () => {
  it('sends the body as JSON and returns a successful response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await postJson('/api/tools/demo', { text: 'hi' });
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith('/api/tools/demo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"text":"hi"}',
      signal: undefined,
    });
  });

  it('maps a failed fetch to NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await codeOf(postJson('/api', {}))).toBe('NETWORK_ERROR');
  });

  it('maps 429 and 413 without a body', async () => {
    respondWith(new Response('', { status: 429 }));
    expect(await codeOf(postJson('/api', {}))).toBe('RATE_LIMITED');
    respondWith(new Response('', { status: 413 }));
    expect(await codeOf(postJson('/api', {}))).toBe('PAYLOAD_TOO_LARGE');
  });

  it('uses the code of a 413 JSON body', async () => {
    respondWith(Response.json({ code: 'IMAGE_TOO_LARGE' }, { status: 413 }));
    expect(await codeOf(postJson('/api', {}))).toBe('IMAGE_TOO_LARGE');
  });

  it('maps a 413 JSON body without a code to PAYLOAD_TOO_LARGE', async () => {
    respondWith(Response.json({}, { status: 413 }));
    expect(await codeOf(postJson('/api', {}, { fallbackCode: 'RENDER_FAILED' }))).toBe(
      'PAYLOAD_TOO_LARGE',
    );
  });

  it('uses the code from a JSON error body', async () => {
    respondWith(Response.json({ code: 'INVALID_REQUEST' }, { status: 400 }));
    expect(await codeOf(postJson('/api', {}))).toBe('INVALID_REQUEST');
  });

  it('falls back to the given code when the body has none', async () => {
    respondWith(Response.json({}, { status: 500 }));
    expect(await codeOf(postJson('/api', {}, { fallbackCode: 'RENDER_FAILED' }))).toBe(
      'RENDER_FAILED',
    );
  });

  it('maps an unreadable error body to NETWORK_ERROR', async () => {
    respondWith(new Response('<html>', { status: 502 }));
    expect(await codeOf(postJson('/api', {}))).toBe('NETWORK_ERROR');
  });
});

describe('postFile', () => {
  it('sends the file as the body with the given content type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('# Hi', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const file = new Blob(['<h1>Hi</h1>']);
    const response = await postFile('/api/tools/demo', file, 'text/html');
    expect(await response.text()).toBe('# Hi');
    expect(fetchMock).toHaveBeenCalledWith('/api/tools/demo', {
      method: 'POST',
      headers: { 'content-type': 'text/html' },
      body: file,
      signal: undefined,
    });
  });

  it('maps errors like postJson', async () => {
    const send = () => codeOf(postFile('/api', new Blob(['x']), 'text/html'));
    respondWith(new Response('', { status: 413 }));
    expect(await send()).toBe('PAYLOAD_TOO_LARGE');
    respondWith(new Response('', { status: 429 }));
    expect(await send()).toBe('RATE_LIMITED');
    respondWith(Response.json({ code: 'NO_TEXT_FOUND' }, { status: 422 }));
    expect(await send()).toBe('NO_TEXT_FOUND');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await send()).toBe('NETWORK_ERROR');
  });
});
