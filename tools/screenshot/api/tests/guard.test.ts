import { Resolver } from 'node:dns/promises';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { HTTPResponse } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, describe, expect, it, type Mock, vi } from 'vitest';
import {
  createApi,
  css,
  green,
  noiseImage,
  openBrowser,
  readImage,
  send,
  type Site,
  startSite,
} from '#tests/fixtureSite.ts';

const guarded = createApi({});
let site: Site;
let listener: net.Server;
let listenerPort: number;
let connections = 0;

beforeAll(async () => {
  site = await startSite();
  listener = net.createServer((socket) => {
    connections += 1;
    socket.on('error', () => undefined);
  });
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  listenerPort = (listener.address() as AddressInfo).port;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await site.close();
  listener.close();
  await (await openBrowser()).close();
});

describe('private addresses', () => {
  it.each([
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5',
    'http://[::1]/',
    'https://127.0.0.1/',
    'http://127.0.0.1:9/',
  ])('refuses %s', async (url) => {
    const response = await send(guarded, { url });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('URL_NOT_ALLOWED');
    expect(response.body.message).not.toMatch(/\d\.\d|localhost/);
  });

  it('sends nothing to a private listener, by address, by name or by redirect', async () => {
    const resolve4 = vi.spyOn(Resolver.prototype, 'resolve4') as unknown as Mock;
    resolve4.mockResolvedValue(['127.0.0.1']);
    site.serve('/redirect', (_request, response) => {
      response.writeHead(302, { location: `http://127.0.0.1:${listenerPort}/` }).end();
    });
    site.page(
      '/script-redirect',
      `<script>location.href = 'http://127.0.0.1:${listenerPort}/'</script>`,
    );

    const responses = [
      await send(guarded, { url: `http://127.0.0.1:${listenerPort}/` }),
      await send(guarded, { url: `http://localhost:${listenerPort}/` }),
      await send(guarded, { url: `http://intranet.example:${listenerPort}/` }),
      await send(guarded, { url: 'http://intranet.example:22/' }),
      await send(site.app(), { url: site.url('/redirect') }),
      await send(site.app(), { url: site.url('/script-redirect') }),
    ];

    expect(responses.map((response) => response.body.code)).toEqual(
      Array(6).fill('URL_NOT_ALLOWED'),
    );
    expect(connections).toBe(0);
  });

  it('captures a page without its private image', async () => {
    const url = site.page(
      '/private-image',
      `<img src="http://127.0.0.1:${listenerPort}/a.png"><img src="http://127.0.0.1:9/a.png">
       <div style="position: absolute; top: 0; width: 100px; height: 100px; background: ${css(green)}"></div>`,
    );
    const response = await send(site.app(), { url });

    expect(response.status).toBe(200);
    expect(response.headers['x-page-ready']).toBe('true');
    expect(readImage(response.body).pixel(50, 50)).toEqual(green);
    expect(connections).toBe(0);
  });
});

describe('limits', () => {
  it('ends at the deadline of the whole request and closes everything', async () => {
    const browser = await openBrowser();
    const contexts = browser.browserContexts().length;
    const url = site.page('/slow', '<p>x</p>');
    const startedAt = performance.now();
    const response = await send(site.app({ deadlineMs: 1500 }), { url, delay: 5000 });

    expect(performance.now() - startedAt).toBeLessThan(2500);
    expect(response.status).toBe(502);
    expect(response.body.code).toBe('PAGE_LOAD_FAILED');
    expect(browser.browserContexts()).toHaveLength(contexts);
  });

  it('answers in time when the browser does not', async () => {
    const browser = await openBrowser();
    for (const step of ['createBrowserContext', 'newPage'] as const) {
      const create = browser.createBrowserContext.bind(browser);
      vi.spyOn(browser, 'createBrowserContext').mockImplementation(async (options) => {
        if (step === 'createBrowserContext') return new Promise(() => undefined);
        const context = await create(options);
        vi.spyOn(context, 'newPage').mockReturnValue(new Promise(() => undefined));
        return context;
      });
      const response = await send(site.app({ deadlineMs: 500 }), { url: site.url('/slow') });
      vi.restoreAllMocks();

      expect(response.body.code).toBe('PAGE_LOAD_FAILED');
    }
    expect(browser.browserContexts()).toHaveLength(1);
  }, 10_000);

  it('does not copy the body of an error page into the API process', async () => {
    const size = 30_000_000;
    site.serve('/large-error', (_request, response) => {
      response.writeHead(404, { 'content-type': 'text/html' });
      response.end(`<h1>Missing</h1><!--${'x'.repeat(size)}-->`);
    });
    const read = vi.spyOn(HTTPResponse.prototype, 'buffer');
    const response = await send(site.app(), { url: site.url('/large-error') });

    expect(response.status).toBe(200);
    expect(read).not.toHaveBeenCalled();
  }, 15_000);

  it('reports an error answer without a page', async () => {
    const response = await send(site.app(), { url: site.url('/unknown') });

    expect(response.body.code).toBe('PAGE_LOAD_FAILED');
  });

  it('ends when the host never answers', async () => {
    const app = createApi({ allowHosts: [`127.0.0.1:${listenerPort}`], loadMs: 2000 });
    const startedAt = performance.now();
    const response = await send(app, { url: `http://127.0.0.1:${listenerPort}/` });
    connections = 0;

    expect(response.status).toBe(502);
    expect(response.body.code).toBe('PAGE_LOAD_FAILED');
    expect(performance.now() - startedAt).toBeLessThan(3500);
  });

  it.each(['http', 'https'])('reports a host that refuses the %s connection', async (protocol) => {
    const closed = await startSite();
    await closed.close();
    const response = await send(createApi({ allowHosts: [closed.host] }), {
      url: `${protocol}://${closed.host}/`,
    });

    expect(response.status).toBe(502);
    expect(response.body.code).toBe('PAGE_LOAD_FAILED');
  });

  it('refuses an image over 4,400,000 bytes', async () => {
    site.image('/noise.png', noiseImage(1280, 1600));
    const url = site.page('/noise', '<img src="/noise.png" style="display: block">');
    const response = await send(site.app(), { url, selector: 'img' });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('OUTPUT_TOO_LARGE');
    expect(response.body.message).toMatch(/JPEG.*scale.*fullPage/);
  });
});

describe('privacy', () => {
  function watchOutput() {
    const lines: string[] = [];
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        lines.push(String(chunk));
        return true;
      });
    }
    return lines;
  }

  it('logs metadata only and writes no file', async () => {
    await openBrowser();
    const url = site.page('/PRIVATE-MARKER', '<p id="PRIVATE-MARKER">x</p>');
    const writes = [
      vi.spyOn(fs, 'writeFile'),
      vi.spyOn(fs, 'writeFileSync'),
      vi.spyOn(fs, 'createWriteStream'),
      vi.spyOn(fs.promises, 'writeFile'),
      vi.spyOn(globalThis, 'fetch'),
    ];
    const lines = watchOutput();

    const saved = await send(site.app(), {
      url: `${url}?q=PRIVATE-MARKER`,
      selector: '#PRIVATE-MARKER',
      device: 'mobile',
    });
    await send(guarded, { url });
    await send(site.app(), { url, width: 400, height: 300, selector: '#PRIVATE-MARKER-2' });
    const log = lines.join('');
    const events = lines.map((line) => JSON.parse(line)).filter((line) => line.event);

    expect(saved.status).toBe(200);
    expect(log).not.toContain('PRIVATE-MARKER');
    expect(log).not.toContain('127.0.0.1');
    expect(writes.map((write) => write.mock.calls.length)).toEqual([0, 0, 0, 0, 0]);
    expect(events[0]).toEqual({
      level: 'info',
      event: 'screenshot_capture',
      requestId: saved.headers['x-request-id'],
      device: 'mobile',
      format: 'png',
      width: readImage(saved.body).width,
      height: readImage(saved.body).height,
      bytes: saved.body.length,
      ready: true,
      outcome: 'CAPTURED',
      durationMs: expect.any(Number),
    });
    expect(events.map(({ device, outcome }) => [device, outcome])).toEqual([
      ['mobile', 'CAPTURED'],
      ['desktop', 'URL_NOT_ALLOWED'],
      ['custom', 'TARGET_NOT_FOUND'],
    ]);
  });

  it('keeps the URL out of the log of an unexpected failure', async () => {
    const url = site.page('/PRIVATE-MARKER', '<p>x</p>');
    const browser = await openBrowser();
    const lines = watchOutput();

    const pending = send(site.app(), { url, delay: 3000 }).then((response) => response);
    await vi.waitFor(() => expect(site.requests.at(-1)).toBe('/PRIVATE-MARKER'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await browser.close();
    const response = await pending;
    const log = lines.join('');

    expect(response.status).toBe(500);
    expect(response.body.code).toBe('INTERNAL_ERROR');
    expect(log).toContain('"level":"error"');
    expect(log).toContain('"outcome":"INTERNAL_ERROR"');
    expect(log).not.toMatch(/PRIVATE-MARKER|127\.0\.0\.1/);
  }, 15_000);

  it('stops when the client leaves', async () => {
    const server = http.createServer(site.app()).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const browser = await openBrowser();
    const contexts = browser.browserContexts().length;
    const url = site.page('/left', '<p>x</p>');
    const lines = watchOutput();

    const client = http.request({
      port: (server.address() as AddressInfo).port,
      method: 'POST',
      path: '/api/tools/screenshot',
      headers: { 'content-type': 'application/json' },
    });
    client.on('error', () => undefined);
    client.end(JSON.stringify({ url, delay: 5000 }));
    await vi.waitFor(() => expect(browser.browserContexts()).toHaveLength(contexts + 1));
    client.destroy();

    await vi.waitFor(() => expect(browser.browserContexts()).toHaveLength(contexts), 1000);
    await vi.waitFor(() => expect(lines.join('')).toContain('"outcome":"CLIENT_LEFT"'));
    expect(lines.join('')).not.toContain('"level":"error"');
    server.close();
  });
});
