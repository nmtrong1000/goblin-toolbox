import puppeteer, { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  bands,
  type Color,
  css,
  openBrowser,
  readImage,
  send,
  type Site,
  solidImage,
  startSite,
} from '#tests/fixtureSite.ts';

const launch = vi.spyOn(puppeteer, 'launch');
let site: Site;

beforeAll(async () => {
  site = await startSite();
  site.page('/simple', '<h1>Simple</h1>');
});

afterAll(async () => {
  await site.close();
  await (await openBrowser()).close();
});

async function expectNothingOpen() {
  const browser = await openBrowser();
  expect(browser.browserContexts()).toHaveLength(1);
  await vi.waitFor(async () => expect(await site.openConnections()).toBe(0));
  await vi.waitFor(() =>
    expect(process.getActiveResourcesInfo().filter((name) => name === 'TCPServerWrap')).toEqual([
      'TCPServerWrap',
    ]),
  );
}

describe('parallel requests', () => {
  it('takes one large screenshot at a time', async () => {
    const original = Page.prototype.screenshot;
    let running = 0;
    let most = 0;
    const spy = vi.spyOn(Page.prototype, 'screenshot').mockImplementation(async function (
      this: Page,
      options,
    ) {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 200));
      return original.call(this, options).finally(() => {
        running -= 1;
      }) as never;
    });
    const app = site.app();
    const url = site.page('/large', bands(3000));
    const responses = await Promise.all(
      [1, 2, 3].map(() => send(app, { url, device: 'mobile', fullPage: true })),
    );
    spy.mockRestore();

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(most).toBe(1);
  });

  it('does not let pages that block during their screenshot hold up other large ones', async () => {
    site.page('/block', `${bands(6000)}<script>onresize = () => { while (true); }</script>`);
    site.page('/long', bands(6000));
    const app = site.app();
    const startedAt = performance.now();
    const responses = await Promise.all(
      ['/block', '/block', '/block', '/long'].map((path) =>
        send(app, { url: site.url(path), fullPage: true }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200]);
    expect(performance.now() - startedAt).toBeLessThan(15_000);
  }, 60_000);

  it('keeps sizes, pages and cookies apart, starts Chromium once and closes everything', async () => {
    const cookies: Array<string | undefined> = [];
    const colors: Color[] = [
      [200, 0, 0],
      [0, 200, 0],
      [0, 0, 200],
      [200, 200, 0],
      [0, 200, 200],
    ];
    site.serve('/parallel', (request, response) => {
      const index = Number(new URL(request.url ?? '', 'http://site').searchParams.get('page'));
      cookies.push(request.headers.cookie);
      response.setHeader('set-cookie', `page=${index}`);
      response.setHeader('content-type', 'text/html');
      response.end(`<body style="background: ${css(colors[index])}">`);
    });
    const app = site.app();

    const images = await Promise.all(
      colors.map(async (_color, index) => {
        const url = site.url(`/parallel?page=${index}`);
        const response = await send(app, { url, width: 400 + index, height: 300 + index });
        return readImage(response.body);
      }),
    );

    expect(images.map((image) => image.size)).toEqual(
      colors.map((_color, index) => [400 + index, 300 + index]),
    );
    expect(images.map((image) => image.pixel(200, 200))).toEqual(colors);
    expect(cookies).toEqual(Array(5).fill(undefined));
    expect(launch).toHaveBeenCalledTimes(1);
    await expectNothingOpen();

    const failed = await send(app, { url: site.url('/simple'), selector: '#missing' });

    expect(failed.status).toBe(422);
    expect(launch).toHaveBeenCalledTimes(1);
    await expectNothingOpen();
  });
});

describe('speed', () => {
  it('captures a simple page on a warm instance in less than 2 seconds', async () => {
    site.image('/lazy.png', solidImage(400, 300, [0, 128, 0]), 50);
    site.page(
      '/long',
      `<style>div { height: 700px }</style>${'<img loading="lazy" src="/lazy.png" width="400" height="300"><div></div>'.repeat(5)}`,
    );
    site.page('/largest', bands(16_000));
    const app = site.app();
    await send(app, { url: site.url('/simple') });

    const durations: Record<string, number> = {};
    for (const [name, body] of Object.entries({
      simple: { url: site.url('/simple') },
      long: { url: site.url('/long'), fullPage: true },
      largest: { url: site.url('/largest'), fullPage: true },
    })) {
      const startedAt = performance.now();
      const response = await send(app, body);
      durations[name] = Math.round(performance.now() - startedAt);
      expect(response.status).toBe(200);
    }
    process.stdout.write(`${JSON.stringify({ benchmark: 'screenshot', durations })}\n`);

    expect(durations.simple).toBeLessThan(2000);
  }, 20_000);
});
