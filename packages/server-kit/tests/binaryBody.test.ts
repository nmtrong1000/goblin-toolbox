/*
 * Raw requests, because supertest always ends the body: these cases need an upload that never
 * finishes. The connection test uses a socket: the node:http client never reuses a connection whose
 * answer came before the end of the body.
 */
import { once } from 'node:events';
import http, { type ClientRequest, type IncomingMessage, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { setTimeout } from 'node:timers/promises';
import { Router } from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '#/index.ts';

const limit = 4;
const upload = Router();
upload.post('/', (request, response) => {
  response.json({ binary: Buffer.isBuffer(request.body), hex: request.body?.toString('hex') });
});
const app = createApp({
  slug: 'sample',
  routes: [{ path: '/api/tools/sample', router: upload, binaryBodyLimit: limit }],
});

let server: Server;

function post(headers: http.OutgoingHttpHeaders = {}): ClientRequest {
  const { port } = server.address() as AddressInfo;
  const request = http.request({
    port,
    path: '/api/tools/sample',
    method: 'POST',
    headers: { 'content-type': 'image/png', ...headers },
  });
  request.on('error', () => {});
  return request;
}

async function answerOf(request: ClientRequest) {
  const answer = await Promise.race([
    once(request, 'response') as Promise<[IncomingMessage]>,
    setTimeout(1000, undefined, { ref: false }),
  ]);
  if (!answer) {
    request.destroy();
    return 'no answer';
  }
  const [response] = answer;
  return { status: response.statusCode, body: JSON.parse(await text(response)) };
}

const tooLarge = {
  status: 413,
  body: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
};

describe('binary body', () => {
  beforeAll(async () => {
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    server = app.listen(0);
    await once(server, 'listening');
  });

  afterAll(() => {
    vi.restoreAllMocks();
    server.closeAllConnections();
    server.close();
  });

  it('answers 413 from content-length before the body is sent', async () => {
    const request = post({ 'content-length': limit + 1 });
    request.flushHeaders();

    expect(await answerOf(request)).toEqual(tooLarge);
    request.destroy();
  });

  it('answers 413 when a body without content-length passes the limit and never ends', async () => {
    const request = post({ 'transfer-encoding': 'chunked' });
    request.write(Buffer.alloc(limit));
    request.write(Buffer.alloc(1));

    expect(await answerOf(request)).toEqual(tooLarge);
    request.destroy();
  });

  it('answers the next request on the same connection after a body was cut off', async () => {
    const socket = connect((server.address() as AddressInfo).port);
    let received = '';
    socket.on('data', (data) => (received += data));
    const head = 'POST /api/tools/sample HTTP/1.1\r\nhost: localhost\r\n';
    socket.write(`${head}transfer-encoding: chunked\r\n\r\n5\r\n12345\r\n`);
    await vi.waitFor(() => expect(received).toContain('HTTP/1.1 413'));
    socket.write(`F4240\r\n${'x'.repeat(1_000_000)}\r\n0\r\n\r\n`);
    socket.write(`${head}content-length: 1\r\n\r\nx`);

    await vi.waitFor(() => expect(received).toContain('{"binary":true,"hex":"78"}'));
    socket.destroy();
  });

  it.each(['image/png', 'application/json'])(
    'passes a chunked %s body of exactly the limit unchanged',
    async (type) => {
      const request = post({ 'content-type': type, 'transfer-encoding': 'chunked' });
      request.write(Buffer.from([0x00, 0xff]));
      request.end(Buffer.from([0x7b, 0x0a]));

      expect(await answerOf(request)).toEqual({
        status: 200,
        body: { binary: true, hex: '00ff7b0a' },
      });
    },
  );

  it.each([{ 'content-length': 0 }, { 'transfer-encoding': 'chunked' }])(
    'gives an empty Buffer for an empty body with %j',
    async (headers) => {
      const request = post(headers);
      request.end();

      expect(await answerOf(request)).toEqual({ status: 200, body: { binary: true, hex: '' } });
    },
  );

  it('gives an empty Buffer when the request has no body headers', async () => {
    const request = post();
    request.removeHeader('content-length');
    request.removeHeader('transfer-encoding');
    request.end();

    expect(await answerOf(request)).toEqual({ status: 200, body: { binary: true, hex: '' } });
  });

  it('still answers the health check below a binary route', async () => {
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://localhost:${port}/api/tools/sample/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', service: 'sample' });
  });

  it('answers the next request after a client aborts an upload', async () => {
    const aborted = post({ 'content-length': limit });
    const received = once(server, 'request') as Promise<[IncomingMessage]>;
    aborted.write(Buffer.alloc(1));
    const [incoming] = await received;
    const closed = once(incoming, 'close').catch(() => {});
    aborted.destroy();
    await closed;
    const next = post();
    next.end(Buffer.from([0xff]));

    expect(await answerOf(next)).toEqual({ status: 200, body: { binary: true, hex: 'ff' } });
  });
});
