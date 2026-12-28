import { once } from 'node:events';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  blue,
  css,
  gradientImage,
  green,
  openBrowser,
  readImage,
  red,
  send,
  sendPage,
  type Site,
  solidImage,
  startSite,
} from '#tests/fixtureSite.ts';

let site: Site;

beforeAll(async () => {
  site = await startSite();
  site.image('/green.png', solidImage(200, 100, green), 100);
  site.serve('/never.png', () => undefined);
  await openBrowser();
});

afterAll(async () => {
  await site.close();
  await (await openBrowser()).close();
});

const block = (color: Parameters<typeof css>[0], style: string) =>
  `<div style="width: 200px; height: 100px; background: ${css(color)}; ${style}"></div>`;

const lateBlock = `<div id="late" style="width: 200px; height: 100px; background: ${css(red)}"></div>`;

async function capture(url: string, body: object = {}, settings = {}) {
  const startedAt = performance.now();
  const response = await send(site.app(settings), { url, ...body });
  const durationMs = performance.now() - startedAt;
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return { ...readImage(response.body), ready: response.headers['x-page-ready'], durationMs };
}

describe('late content', () => {
  const lazyImage = '<img id="image" loading="lazy" src="/green.png">';
  const observedImage = `<img id="image" data-src="/green.png" width="200" height="100"><script>
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) image.src = image.dataset.src;
    }).observe(image)</script>`;
  const debouncedBackground = `<div id="image" style="width: 200px; height: 100px"></div><script>
    let timer;
    addEventListener('scroll', () => {
      if (image.getBoundingClientRect().top > innerHeight) return;
      timer ??= setTimeout(() => (image.style.background = 'url(/green.png)'), 300);
    })</script>`;

  it.each([
    ['loading="lazy"', lazyImage, ''],
    ['an IntersectionObserver', observedImage, ''],
    ['a debounced scroll handler and a CSS background', debouncedBackground, ''],
    ['smooth scrolling', observedImage, 'html { scroll-behavior: smooth }'],
  ])('loads an image on scroll with %s', async (_name, image, style) => {
    const url = site.page(
      '/lazy',
      `<style>body { height: 5000px } ${style}</style><div style="height: 4500px"></div>${image}`,
    );
    const result = await capture(url, { fullPage: true });

    expect(result.size).toEqual([1280, 5000]);
    expect(result.pixel(100, 4550)).toEqual(green);
    expect(result.ready).toBe('true');
  });

  it('loads lazy content for an area and does not wait for a lazy image it never reached', async () => {
    const url = site.page(
      '/area',
      `<div style="height: 9000px; padding-top: 2000px">
         <img loading="lazy" src="/green.png" style="display: block">
       </div><img loading="lazy" src="/never.png">`,
    );
    const clip = { x: 0, y: 2000, width: 200, height: 100 };

    const area = await capture(url, { clip });
    const screen = await capture(url);

    expect(area.corners()).toEqual(Array(5).fill(green));
    expect([area.ready, screen.ready]).toEqual(['true', 'true']);
  });

  it.each([
    ['crosses the bottom edge of the screen', '-100% 0% 0% 0%', 'observe()'],
    [
      'is on the screen, from a script that loads late',
      '0%',
      `onload = () => {
        const script = document.createElement('script');
        script.src = '/observe.js';
        document.head.append(script);
      }`,
    ],
  ])('loads content that the page adds when its place %s', async (_name, rootMargin, start) => {
    site.serve('/observe.js', (_request, response) => {
      setTimeout(() => response.end('setTimeout(observe, 40)'), 300);
    });
    const url = site.page(
      '/observed',
      `<div style="height: 1800px"></div><div id="place" style="height: 320px"></div>
       <div style="height: 900px"></div>
       <script>
         function observe() {
           new IntersectionObserver(([entry]) => {
             if (entry.isIntersecting) place.style.background = '${css(green)}';
           }, { rootMargin: '${rootMargin}' }).observe(place);
         }
         ${start}
       </script>`,
    );
    const result = await capture(url, { fullPage: true });

    expect(result.ready).toBe('true');
    expect(result.pixel(100, 1900)).toEqual(green);
  });

  it('loads lazy images although another image never answers', async () => {
    const url = site.page(
      '/never-and-lazy',
      `<img src="/never.png" style="position: absolute"><div style="height: 4500px"></div>
       <img loading="lazy" src="/green.png" style="display: block">`,
    );
    const result = await capture(url, { fullPage: true }, { readyMs: 7000 });

    expect(result.pixel(100, 4550)).toEqual(green);
    expect(result.ready).toBe('false');
  }, 20_000);

  const setColor = `document.querySelector('#late').style.background = '${css(green)}'`;

  it.each([
    ['a fetch', `<script>fetch('/slow-data').then(() => { ${setColor} })</script>`],
    [
      'a script added on load',
      `<script>addEventListener('load', () => {
         const script = document.createElement('script');
         script.src = '/slow-script.js';
         document.body.append(script);
       })</script>`,
    ],
    [
      'a dynamic import',
      `<script type="module">
         await new Promise((resolve) => setTimeout(resolve, 0));
         import('/slow-script.js');
       </script>`,
    ],
  ])('waits for content that comes with %s', async (_name, script) => {
    site.serve('/slow-data', (_request, response) => {
      setTimeout(() => response.end('{}'), 1500);
    });
    site.serve('/slow-script.js', (_request, response) => {
      response.setHeader('content-type', 'text/javascript');
      setTimeout(() => response.end(setColor), 1500);
    });
    const result = await capture(site.page('/late', `${lateBlock}${script}`));

    expect(result.pixel(100, 50)).toEqual(green);
    expect(result.ready).toBe('true');
  });

  it('counts the quiet time from the load event, not from a slow document', async () => {
    site.serve('/slow-document', (_request, response) => {
      const script = `<script>addEventListener('load', () => setTimeout(() => {
        document.querySelector('#late').style.background = 'url(/green.png)';
      }, 100))</script>`;
      setTimeout(() => sendPage(response, `${lateBlock}${script}`), 700);
    });

    expect((await capture(site.url('/slow-document'))).pixel(100, 50)).toEqual(green);
  });

  it('does not wait longer than 5 seconds for a request that stays open', async () => {
    const url = site.page('/long-poll', `${block(green, '')}<script>fetch('/never.png')</script>`);
    const result = await capture(url);

    expect(result.ready).toBe('true');
    expect(result.durationMs).toBeGreaterThan(4500);
    expect(result.durationMs).toBeLessThan(7500);
  }, 20_000);

  it('waits for a slow image, a sharp image and fading text', async () => {
    site.image('/slow.png', solidImage(200, 100, red), 3000);
    site.image('/sharp.png', solidImage(200, 100, blue), 800);
    site.image('/blurred.png', solidImage(2, 1, [128, 128, 128]));
    const url = site.page(
      '/complete',
      `<style>
         img, div { display: block; width: 200px; height: 100px }
         @keyframes fade { from { opacity: 0 } }
         #text { background: ${css(green)}; animation: fade 2s }
       </style>
       <img src="/slow.png"><img id="photo" src="/blurred.png" style="filter: blur(5px)"><div id="text"></div>
       <script>
         const sharp = new Image();
         sharp.onload = () => { photo.src = sharp.src; photo.style.filter = 'none' };
         sharp.src = '/sharp.png';
       </script>`,
    );
    const result = await capture(url);

    expect([result.pixel(100, 50), result.pixel(100, 150), result.pixel(100, 250)]).toEqual([
      red,
      blue,
      green,
    ]);
    expect(result.ready).toBe('true');
  });

  it('shows large images that the page decodes asynchronously', async () => {
    site.image('/large.png', gradientImage(6000, 6000), 600);
    const image = '<img decoding="async" width="300" height="300" src="/large.png?';
    const url = site.page('/large', [0, 1, 2, 3].map((index) => `${image}${index}">`).join(''));
    for (const body of [{}, { fullPage: true }]) {
      const result = await capture(url, body);

      for (const x of [150, 450, 750, 1050]) expect(result.pixel(x, 150)[0]).toBe(0);
    }
  }, 30_000);

  it('waits the extra delay', async () => {
    const url = site.page(
      '/delay',
      `<div id="late" style="width: 200px; height: 100px"></div><script>
         setTimeout(() => (late.style.background = '${css(blue)}'), 1200)</script>`,
    );
    const result = await capture(url, { delay: 1500 });

    expect(result.pixel(100, 50)).toEqual(blue);
  });
});

describe('animations', () => {
  it('moves long and endless animations to a visible state', async () => {
    const url = site.page(
      '/animations',
      `<style>@keyframes fade { from { opacity: 0 } } @keyframes pulse { to { opacity: 0.5 } }</style>
       ${block(red, 'animation: fade 60s 10s both')}
       ${block(green, 'animation: pulse 3s infinite alternate')}
       <div id="moved" style="width: 200px; height: 100px; background: ${css(blue)}; opacity: 0; transition: opacity 60s"></div>
       <script>addEventListener('load', () => { moved.style.opacity = 1 })</script>`,
    );
    const result = await capture(url);

    expect([result.pixel(100, 50), result.pixel(100, 150), result.pixel(100, 250)]).toEqual([
      red,
      green,
      blue,
    ]);
    expect(result.ready).toBe('true');
  });

  it('ends an animation that follows the scroll position', async () => {
    const url = site.page(
      '/view-timeline',
      `<style>@keyframes fade { from { opacity: 0 } }</style><div style="height: 2000px"></div>
       ${block(green, 'animation: fade linear both; animation-timeline: view()')}
       <div style="height: 500px"></div>`,
    );

    expect((await capture(url, { fullPage: true })).pixel(100, 2050)).toEqual(green);
  });

  it('shows an image that fades in after its load event', async () => {
    const url = site.page(
      '/fade',
      `<img src="/green.png" style="display: block; opacity: 0; transition: opacity 30s"
         onload="this.style.opacity = 1">`,
    );

    expect((await capture(url)).pixel(100, 50)).toEqual(green);
  });
});

describe('pages that do not cooperate', { timeout: 30_000 }, () => {
  it('captures a page whose image never answers', async () => {
    const url = site.page(
      '/endless',
      `${block(green, '')}<img src="/never.png">${block(red, 'animation: pulse 60s')}
       <style>@keyframes pulse { from { opacity: 0 } }</style>`,
    );
    const result = await capture(url, {}, { readyMs: 2000 });

    expect(result.ready).toBe('false');
    expect([result.pixel(100, 50), result.pixel(100, 170)]).toEqual([green, red]);
    expect(result.durationMs).toBeGreaterThan(2000);
    expect(result.durationMs).toBeLessThan(4000);
  });

  it('is not complete when the page reaches the limit of 100 MB', async () => {
    const part = Buffer.alloc(1024 * 1024);
    site.serve('/huge', async (_request, response) => {
      for (let sent = 0; sent < 110 && !response.destroyed; sent += 1) {
        if (!response.write(part)) await once(response, 'drain').catch(() => undefined);
      }
      response.end();
    });
    site.image('/late', solidImage(200, 100, green), 3000);
    site.page(
      '/over-limit',
      '<img src="/late"><script>fetch("/huge").then((answer) => answer.arrayBuffer())</script>',
    );
    const response = await send(site.app(), { url: site.url('/over-limit') });

    expect(response.status).toBe(200);
    expect(response.headers['x-page-ready']).toBe('false');
  });

  it('captures a page that blocks its main thread again and again', async () => {
    const url = site.page(
      '/blocked',
      `${block(green, '')}<script>setInterval(() => { while (true); }, 100)</script>`,
    );
    for (const body of [{}, { fullPage: true }, { selector: 'div' }]) {
      const result = await capture(url, body, { readyMs: 1000 });

      expect(result.ready).toBe('false');
      expect(result.pixel(100, 50)).toEqual(green);
      expect(result.durationMs).toBeLessThan(6000);
    }
  });

  it('captures a page that starts to block during the delay', async () => {
    const url = site.page(
      '/blocked-late',
      `${block(green, '')}<script>setTimeout(() => { while (true); }, 1500)</script>`,
    );

    expect((await capture(url, { delay: 1500 })).pixel(100, 50)).toEqual(green);
  });

  it.each(['127.0.0.1', 'localhost'])('follows a script to a page on %s', async (hostname) => {
    const host = `${hostname}:${site.port}`;
    site.page('/next', `<div style="height: 2000px"></div><img loading="lazy" src="/green.png">`);
    const url = site.page(
      '/first',
      `<script>setTimeout(() => (location.href = 'http://${host}/next'), 300)</script>`,
    );
    const result = await capture(
      url,
      { fullPage: true },
      { allowHosts: [site.host, `localhost:${site.port}`] },
    );

    expect(result.pixel(100, 2050)).toEqual(green);
    expect(result.ready).toBe('true');
  });

  it('captures a page that blocks on a synchronous request', async () => {
    const url = site.page(
      '/synchronous',
      `${block(green, '')}<script>addEventListener('load', () => setTimeout(() => {
         const request = new XMLHttpRequest();
         request.open('GET', '/never.png', false);
         request.send();
       }, 100))</script>`,
    );
    for (const body of [{}, { selector: 'div' }]) {
      const result = await capture(url, body, { readyMs: 1000 });

      expect(result.pixel(100, 50)).toEqual(green);
      expect(result.ready).toBe('false');
    }
  });

  it('closes dialogs and popups', async () => {
    const url = site.page(
      '/dialogs',
      `<script>
         alert('stop');
         open('/dialogs-popup');
         for (let index = 0; index < 5; index += 1) open('/dialogs-popup', '_blank', 'noopener');
         addEventListener('load', () => { confirm('stop'); prompt('stop') });
         onbeforeunload = () => 'stop';
       </script>${block(green, '')}`,
    );
    site.page('/dialogs-popup', '<p>Popup</p>');
    const pages: number[] = [];
    const browser = await openBrowser();
    const pending = capture(url, { delay: 1500 });
    await new Promise((resolve) => setTimeout(resolve, 1700));
    pages.push(browser.targets().filter((target) => target.type() === 'page').length);
    const result = await pending;

    expect(result.pixel(100, 50)).toEqual(green);
    expect(result.ready).toBe('true');
    expect(pages).toEqual([2]);
  });

  it('does not load popups, also when they open more popups', async () => {
    let loads = 0;
    site.serve('/chain', (request, response) => {
      loads += 1;
      const depth = Number(new URL(request.url ?? '', 'http://site').searchParams.get('depth'));
      const open = `open('/chain?depth=${depth + 1}&' + Math.random(), '_blank', 'noopener');`;
      sendPage(response, `${block(green, '')}<script>${depth < 3 ? open.repeat(2) : ''}</script>`);
    });
    const result = await capture(site.url('/chain'));

    expect(result.pixel(100, 50)).toEqual(green);
    expect(loads).toBe(1);
  });

  it('is not misled by a page that replaces browser functions', async () => {
    const url = site.page(
      '/hostile',
      `<script>
         const fail = () => { throw new Error('broken') };
         window.requestAnimationFrame = window.scrollTo = window.setTimeout = fail;
         document.getAnimations = document.querySelector = fail;
         window.Promise = Element.prototype.getBoundingClientRect = fail;
         Array.prototype.map = Array.prototype.filter = Array.prototype.every = fail;
       </script><div style="height: 1000px"></div>${block(green, '')}`,
    );
    const result = await capture(url, { selector: 'div:last-of-type' });

    expect(result.size).toEqual([200, 100]);
    expect(result.corners()).toEqual(Array(5).fill(green));
    expect(result.ready).toBe('true');
  });

  it('captures the error page of a site', async () => {
    for (const status of [403, 404, 500, 502]) {
      site.serve('/error', (_request, response) => {
        response.statusCode = status;
        sendPage(response, block(blue, ''));
      });

      expect((await capture(site.url('/error'))).pixel(100, 50)).toEqual(blue);
    }
  });
});
