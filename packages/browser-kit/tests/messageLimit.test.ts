import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getBrowser, messageTooLarge } from '@goblin/browser-kit';
import { limitMessages } from '#/messageLimit.ts';

const megabyte = 1024 * 1024;

describe('limitMessages', () => {
  function start() {
    const pipe = new PassThrough();
    const received: string[] = [];
    pipe.on('data', (data: Buffer) => received.push(data.toString()));
    limitMessages(pipe);
    return { received, send: (data: string | Buffer) => pipe.emit('data', Buffer.from(data)) };
  }

  it('passes messages that are split or share a chunk unchanged', () => {
    const { received, send } = start();

    for (const part of [
      '{"id":1}\0',
      '{"id"',
      ':2,"a":"é',
      '"}\0{"id":3}\0{"id":4}\0{"i',
      'd":5}',
      '\0',
    ]) {
      send(part);
    }

    expect(received).toEqual(
      ['{"id":1}', '{"id":2,"a":"é"}', '{"id":3}', '{"id":4}', '{"id":5}'].map(
        (text) => `${text}\0`,
      ),
    );
  });

  it('passes a message of exactly 32 MB and drops an event with one byte more', () => {
    const { received, send } = start();

    send(Buffer.concat([Buffer.alloc(32 * megabyte - 1, 'a'), Buffer.from('\0')]));
    send(Buffer.concat([Buffer.alloc(32 * megabyte, 'a'), Buffer.from('\0{"id":1}\0')]));

    expect(received.map((message) => message.length)).toEqual([32 * megabyte, 9]);
  });

  it('answers a command as soon as its answer passes the limit, then drops the rest', () => {
    const { received, send } = start();

    send('{"i');
    send('d":17,"result":{"data":"');
    for (let sent = 0; sent < 33; sent += 1) send(Buffer.alloc(megabyte, 'a'));
    const answer = { id: 17, error: { code: -32000, message: messageTooLarge } };
    expect(received.length).toBe(1);
    expect(received[0]).toBe(`${JSON.stringify(answer)}\0`);

    send('"},"sessionId":"AB"}\0{"id":18}\0');
    expect(received.slice(1)).toEqual(['{"id":18}\0']);
  });
});

it('sends nothing to a listener that was removed later, as Puppeteer does when it closes', () => {
  const pipe = new PassThrough();
  const listener = vi.fn();
  pipe.on('data', listener);
  limitMessages(pipe);
  pipe.off('data', listener);
  pipe.emit('data', Buffer.from('{"id":1}\0'));

  expect(listener).not.toHaveBeenCalled();
});

describe('a page that sends too much', () => {
  const huge = String.raw`'\u0001'.repeat(95e6)`;
  const pages: Record<string, string> = {
    '/ok': '<title>ok</title>',
    '/console': `<script>console.log(${huge})</script>`,
    '/throw': `<script>throw ${huge}</script>`,
    '/worker': `<script>new Worker(URL.createObjectURL(new Blob([${JSON.stringify(`console.log(${huge})`)}])))</script>`,
    '/noise': `<body style="margin:0"><canvas width="4000" height="4000"></canvas><script>
      const context = document.querySelector('canvas').getContext('2d');
      const image = context.createImageData(4000, 4000);
      const pixels = new Uint32Array(image.data.buffer);
      for (let i = 0; i < pixels.length; i++) pixels[i] = Math.random() * 2 ** 32 | 0xff000000;
      context.putImageData(image, 0, 0)</script>`,
  };
  const site = http.createServer((request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(pages[request.url ?? '']);
  });
  let origin = '';
  let healthy: Page;

  beforeAll(async () => {
    site.listen(0, '127.0.0.1');
    await once(site, 'listening');
    origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
    const browser = await getBrowser({ untrustedPages: true });
    healthy = await (await browser.createBrowserContext()).newPage();
  }, 60_000);

  afterAll(async () => {
    await healthy.browser().close();
    site.close();
  }, 60_000);

  it.each(['/console', '/throw', '/worker'])(
    'leaves the process and other pages alive after %s',
    async (path) => {
      const pipe = healthy.browser().process()?.stdio[4] as Socket;
      const before = pipe.bytesRead;
      const context = await healthy.browser().createBrowserContext();
      const page = await context.newPage();
      await page.goto(`${origin}${path}`);
      await vi.waitFor(() => expect(pipe.bytesRead - before).toBeGreaterThan(512 * megabyte), {
        timeout: 40_000,
      });

      await healthy.goto(`${origin}/ok`);
      expect(await healthy.title()).toBe('ok');
      expect((await healthy.screenshot()).length).toBeGreaterThan(0);
      await context.close();
    },
    60_000,
  );

  it('rejects a screenshot that is too large and keeps the page usable', async () => {
    const context = await healthy.browser().createBrowserContext();
    const page = await context.newPage();
    await page.goto(`${origin}/noise`);

    const outcome = await page.screenshot({ clip: { x: 0, y: 0, width: 4000, height: 4000 } }).then(
      () => 'success',
      (error: Error) => error.message,
    );

    expect(outcome).toContain(messageTooLarge);
    expect(
      (await page.screenshot({ clip: { x: 0, y: 0, width: 9, height: 9 } })).length,
    ).toBeGreaterThan(0);
    await context.close();
  }, 60_000);
});
