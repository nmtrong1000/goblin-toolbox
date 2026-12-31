import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bandColor,
  bands,
  blue,
  css,
  green,
  magenta,
  noiseImage,
  openBrowser,
  readImage,
  red,
  send,
  type Site,
  solidImage,
  startSite,
  white,
} from '#tests/fixtureSite.ts';

let site: Site;
let app: ReturnType<Site['app']>;

const sectionPage = `
  <style>
    body { height: 3000px; position: relative; background: ${css(green)} }
    #section { position: absolute; left: 100px; top: 1500px; width: 400px; height: 600px; background: ${css(magenta)} }
    #hidden { display: none }
    #fraction { position: absolute; left: 10.4px; top: 20.6px; width: 50.3px; height: 30.2px; background: ${css(blue)} }
  </style>
  <div id="section"></div><div id="hidden">x</div><div id="fraction"></div>`;

beforeAll(async () => {
  site = await startSite();
  app = site.app();
  site.page(
    '/colors',
    `<style>body { background: ${css(blue)} } @media (max-width: 600px) { body { background: ${css(red)} } }</style>`,
  );
  site.page('/section', sectionPage);
  site.page('/3000', bands(3000));
  site.page('/40000', bands(40_000));
});

afterAll(async () => {
  await site.close();
  await (await openBrowser()).close();
});

async function capture(path: string, body: object = {}) {
  const response = await send(app, { url: site.url(path), ...body });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return readImage(response.body);
}

describe('screen size', () => {
  it.each([
    ['no device', {}, [1280, 800], blue],
    ['mobile', { device: 'mobile' }, [1170, 2532], red],
    ['tablet', { device: 'tablet' }, [1536, 2048], blue],
    ['iPhone 15 Pro', { device: 'iPhone 15 Pro' }, [1179, 1977], red],
    ['a scale with decimals', { device: 'Nexus 5X' }, [1082, 1922], red],
    ['a custom size', { width: 400, height: 300, scale: 2 }, [800, 600], red],
    ['the smallest custom size', { width: 320, height: 200, scale: 1 }, [320, 200], red],
    ['the largest custom size', { width: 1920, height: 2000, scale: 3 }, [5760, 6000], blue],
  ])('captures %s', async (_name, screen, size, color) => {
    const image = await capture('/colors', screen);

    expect(image.size).toEqual(size);
    expect(image.corners()).toEqual(Array(5).fill(color));
  });

  it('sends a phone user agent and touch only for the phone', async () => {
    const userAgents: Array<string | undefined> = [];
    site.serve('/agent', (request, response) => {
      userAgents.push(request.headers['user-agent']);
      response.setHeader('content-type', 'text/html');
      response.end(
        `<script>document.documentElement.style.background = navigator.maxTouchPoints ? '${css(red)}' : '${css(blue)}'</script>`,
      );
    });

    expect((await capture('/agent', { device: 'mobile' })).pixel(5, 5)).toEqual(red);
    expect((await capture('/agent')).pixel(5, 5)).toEqual(blue);
    expect(userAgents[0]).toMatch(/iPhone.*Mobile.*Safari/);
    expect(userAgents[1]).not.toMatch(/Mobile/);
  });
});

describe('full page', () => {
  it.each([
    ['/3000', true, 3000],
    ['/40000', true, 16_000],
    ['/3000', false, 800],
    ['/40000', false, 800],
  ])('captures %s with fullPage %s', async (path, fullPage, height) => {
    const image = await capture(path, { fullPage });

    expect(image.size).toEqual([1280, height]);
    for (let y = 50; y < height; y += 100) {
      expect(image.pixel(640, y)).toEqual(bandColor((y - 50) / 100));
    }
  });

  it('does not stretch 100vh', async () => {
    site.page(
      '/vh',
      `<div style="height: 100vh; background: ${css(red)}"></div>
       <div style="height: 2200px; background: ${css(green)}"></div>`,
    );
    const image = await capture('/vh', { fullPage: true });

    expect(image.size).toEqual([1280, 3000]);
    expect([image.pixel(0, 799), image.pixel(0, 800)]).toEqual([red, green]);
  });

  it('keeps the screen width of a phone when the page has no viewport tag', async () => {
    site.page('/wide', bands(3000, '980px'), '');
    const image = await capture('/wide', { device: 'mobile', fullPage: true });

    expect(image.size).toEqual([1170, Math.round((3000 * 1170) / 980)]);
    for (let index = 0; index < 30; index += 1) {
      const y = ((index * 100 + 50) * 1170) / 980;
      expect(image.pixel(1169, y)).toEqual(bandColor(index));
    }
  });

  it.each([
    ['desktop', 1, [16_000, 32_000]],
    ['mobile', 3, [5333, 10_666, 15_999, 21_332, 26_665, 31_998, 37_331]],
  ])(
    'gives a long page in parts without a gap on %s',
    async (device, scale, offsets) => {
      const starts: number[] = [];
      let offset: number | undefined = 0;
      while (offset !== undefined) {
        const response = await send(app, {
          url: site.url('/40000'),
          device,
          fullPage: true,
          offset,
        });
        const image = readImage(response.body);
        const height = (image.size[1] ?? 0) / scale;
        expect(response.headers['x-page-height']).toBe('40000');
        for (let y = Math.ceil(offset / 100) * 100 + 50; y < offset + height; y += 100) {
          expect(image.pixel(100, (y - offset) * scale)).toEqual(bandColor((y - 50) / 100));
        }
        const next: string | undefined = response.headers['x-page-next-offset'];
        expect(offset + height).toBeCloseTo(Number(next ?? 40_000), 0);
        offset = next === undefined ? undefined : Number(next);
        if (offset !== undefined) starts.push(offset);
      }
      expect(starts).toEqual(offsets);
    },
    40_000,
  );

  it('gives a shorter part when the image would have too many bytes or pixels', async () => {
    site.image('/noise.png', noiseImage(1280, 800));
    site.page('/heavy', '<div style="height: 6000px; background: url(/noise.png)"></div>');
    const heavy = await send(app, { url: site.url('/heavy'), fullPage: true });

    expect(heavy.status).toBe(200);
    expect(heavy.body.length).toBeLessThanOrEqual(4_400_000);
    const next = Number(heavy.headers['x-page-next-offset']);
    expect(next).toBeGreaterThan(300);
    expect(readImage(heavy.body).size).toEqual([1280, next]);

    const wide = { url: site.url('/40000'), width: 1920, height: 1080, scale: 3, fullPage: true };
    expect((await send(app, wide)).headers['x-page-next-offset']).toBe('2893');
  }, 20_000);

  it('loads the images of a later part and refuses an offset after the end', async () => {
    site.image('/late.png', solidImage(100, 100, blue));
    site.page(
      '/late',
      '<div style="height: 19900px"></div><img loading="lazy" src="/late.png" style="display: block">',
    );
    const body = { url: site.url('/late'), fullPage: true };
    const image = readImage((await send(app, { ...body, offset: 16_000 })).body);

    expect(image.size).toEqual([1280, 4000]);
    expect(image.pixel(50, 3950)).toEqual(blue);
    expect((await send(app, { ...body, offset: 20_000 })).body.code).toBe('TARGET_NOT_FOUND');
  });

  it('cuts a long phone page at 16,000 image pixels', async () => {
    const image = await capture('/40000', { device: 'mobile', fullPage: true });

    expect(image.size).toEqual([1170, 15_999]);
    for (let index = 0; index < 53; index += 1) {
      expect(image.pixel(600, (index * 100 + 50) * 3)).toEqual(bandColor(index));
    }
  });

  it('keeps the screen width when a desktop page overflows to the side', async () => {
    site.page('/overflow', bands(1000, '2000px'));

    expect((await capture('/overflow', { fullPage: true })).size).toEqual([1280, 1000]);
  });

  it.each([
    ['with a zoomed-out layout', ''],
    ['with content wider than the screen', undefined],
  ])('is as high as the screen for a short phone page %s', async (_name, head) => {
    site.page('/short', `<div style="width: 500px; height: 300px"></div>`, head);

    const screen = await capture('/short', { device: 'mobile' });
    const page = await capture('/short', { device: 'mobile', fullPage: true });

    expect([screen.size, page.size]).toEqual([
      [1170, 2532],
      [1170, 2532],
    ]);
  });

  it('keeps all content of a phone page that is wider than the screen and longer', async () => {
    site.page('/wide-long', bands(1500, '2000px'));
    const image = await capture('/wide-long', { device: 'mobile', fullPage: true });

    expect(image.size).toEqual([1170, 4500]);
    expect(image.pixel(600, 4350)).toEqual(bandColor(14));
  });

  it('shows a fixed header once, at the top', async () => {
    site.page(
      '/fixed',
      `<div style="position: fixed; top: 0; width: 100%; height: 50px; background: ${css(red)}"></div>
       <div style="height: 3000px; background: ${css(green)}"></div>`,
    );
    const image = await capture('/fixed', { fullPage: true });

    expect(image.pixel(640, 25)).toEqual(red);
    for (let y = 50; y < 3000; y += 10) expect(image.pixel(640, y)).toEqual(green);
  });
});

describe('right-to-left pages', () => {
  const page = (width: number, height: number) => `
    <style>
      html { direction: rtl; background: ${css(green)} }
      #start { width: 200px; height: 100px; background: ${css(magenta)} }
      #end { position: absolute; top: 200px; left: ${1280 - width}px; width: 50px; height: 50px; background: ${css(blue)} }
    </style>
    <div id="start"></div><div style="width: ${width}px; height: ${height - 100}px"></div>`;

  it.each([
    ['short', 100, 300, 800],
    ['long', 100, 3000, 3000],
    ['short and wide', 2000, 300, 800],
    ['long and wide', 2000, 3000, 3000],
  ])('captures a %s page', async (_name, width, height, fullHeight) => {
    site.page('/rtl', page(width, height));
    const body = { fullPage: true };
    const [screen, full, section] = [
      await capture('/rtl'),
      await capture('/rtl', body),
      await capture('/rtl', { selector: '#start' }),
    ];

    expect(full.size).toEqual([1280, fullHeight]);
    for (const image of [screen, full]) {
      expect([1079, 1080, 1279].map((x) => image.pixel(x, 50))).toEqual([green, magenta, magenta]);
    }
    expect(section.size).toEqual([200, 100]);
    expect(section.corners()).toEqual(Array(5).fill(magenta));
  });

  it.each([
    ['fits the screen', 100],
    ['is wider than the screen', 500],
    ['is much wider than the screen', 2000],
  ])('captures the start of a phone page that %s', async (_name, width) => {
    site.page('/rtl', page(width, 300));
    for (const fullPage of [false, true]) {
      const image = await capture('/rtl', { device: 'mobile', fullPage });

      expect(image.size).toEqual([1170, 2532]);
      expect([569, 570, 1169].map((x) => image.pixel(x, 150))).toEqual([green, magenta, magenta]);
    }
    const section = await capture('/rtl', { device: 'mobile', selector: '#start' });

    expect(section.size).toEqual([600, 300]);
    expect(section.corners()).toEqual(Array(5).fill(magenta));
  });

  it('counts a clip from the left end of the page, also for an area as large as the screen', async () => {
    site.page('/rtl', page(2000, 3000).replace('</style>', '</style><div id="end"></div>'));
    const small = await capture('/rtl', { clip: { x: 0, y: 200, width: 50, height: 50 } });
    const large = await capture('/rtl', { clip: { x: 0, y: 150, width: 1280, height: 800 } });

    expect(small.corners()).toEqual(Array(5).fill(blue));
    expect([large.pixel(25, 75), large.pixel(60, 75)]).toEqual([blue, green]);
  });
});

describe('selector', () => {
  it('finds a section inside a scroll area, with its lazy image', async () => {
    site.image('/lazy.png', solidImage(200, 200, blue), 100);
    site.page(
      '/scroll-area',
      `<style>
         html, body { height: 100%; overflow: hidden }
         #app { height: 100%; overflow: auto }
         #inside { margin-top: 5000px; width: 400px; height: 300px; background: ${css(magenta)} }
       </style>
       <div id="app"><div id="inside"><img loading="lazy" src="/lazy.png" style="display: block"></div>
       <div style="height: 1000px"></div></div>`,
    );
    const image = await capture('/scroll-area', { selector: '#inside' });

    expect(image.size).toEqual([400, 300]);
    expect([image.pixel(100, 100), image.pixel(399, 299)]).toEqual([blue, magenta]);
  });

  it.each([
    ['desktop', {}, [400, 600]],
    ['scale 2', { width: 1000, height: 700, scale: 2 }, [800, 1200]],
    ['mobile', { device: 'mobile' }, [1200, 1800]],
  ])('captures one section on %s', async (_name, screen, size) => {
    const image = await capture('/section', { ...screen, selector: '#section' });

    expect(image.size).toEqual(size);
    expect(image.corners()).toEqual(Array(5).fill(magenta));
  });

  it('rounds the box out to whole pixels', async () => {
    const image = await capture('/section', { selector: '#fraction' });

    expect(image.size).toEqual([51, 31]);
    expect(image.pixel(25, 15)).toEqual(blue);
  });

  it('finds the section after lazy images above moved it, with its own lazy image', async () => {
    site.image('/tall.png', solidImage(10, 900, red), 200);
    site.image('/inside.png', solidImage(200, 200, blue), 200);
    site.page(
      '/moving',
      `<div style="height: 1500px"></div>
       ${'<img src="/tall.png" loading="lazy" style="display: block">'.repeat(3)}
       <div id="section" style="width: 400px; height: 300px; background: ${css(magenta)}">
         <img src="/inside.png" loading="lazy" style="display: block">
       </div><div style="height: 2000px"></div>`,
    );
    const image = await capture('/moving', { selector: '#section' });

    expect(image.size).toEqual([400, 300]);
    expect([image.pixel(0, 0), image.pixel(199, 199)]).toEqual([blue, blue]);
    expect([image.pixel(399, 0), image.pixel(0, 299)]).toEqual([magenta, magenta]);
  });

  it.each([
    ['#missing', 422, 'TARGET_NOT_FOUND'],
    ['#hidden', 422, 'TARGET_NOT_FOUND'],
    ['##', 400, 'INVALID_REQUEST'],
  ])('refuses %s', async (selector, status, code) => {
    const response = await send(app, { url: site.url('/section'), selector });

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(response.body.message).not.toContain(selector);
  });
});

describe('clip', () => {
  it.each([
    ['inside', { x: 100, y: 1500, width: 400, height: 600 }, [400, 600], magenta],
    ['over the bottom', { x: 100, y: 2900, width: 400, height: 600 }, [400, 100], green],
    ['over the right side', { x: 1200, y: 0, width: 400, height: 10 }, [80, 10], green],
  ])('captures an area %s', async (_name, clip, size, color) => {
    const image = await capture('/section', { clip });

    expect(image.size).toEqual(size);
    expect(image.corners()).toEqual(Array(5).fill(color));
  });

  it.each([
    { x: 100, y: 3000, width: 400, height: 600 },
    { x: 1280, y: 0, width: 400, height: 600 },
  ])('refuses the area %j outside the page', async (clip) => {
    const response = await send(app, { url: site.url('/section'), clip });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('TARGET_NOT_FOUND');
  });

  it.each([
    ['clip', { clip: { x: 0, y: 0, width: 30_000, height: 100 } }],
    ['selector', { selector: '#row' }],
  ])('cuts a wide %s at 16,000 image pixels', async (_name, target) => {
    const cells = Array.from(
      { length: 300 },
      (_value, index) =>
        `<div style="flex: 0 0 100px; background: ${css(bandColor(index))}"></div>`,
    );
    site.page(
      '/row',
      `<div id="row" style="display: flex; width: 30000px; height: 100px">${cells.join('')}</div>`,
    );
    const image = await capture('/row', target);

    expect(image.size).toEqual([16_000, 100]);
    for (let index = 0; index < 160; index += 1) {
      expect(image.pixel(index * 100 + 50, 50)).toEqual(bandColor(index));
    }
  });

  it('shows WebGL content', async () => {
    site.page(
      '/webgl',
      `<canvas id="canvas" width="200" height="200"></canvas><script>
        const gl = canvas.getContext('webgl');
        gl.clearColor(0, 0, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      </script>`,
    );
    const image = await capture('/webgl', { selector: '#canvas' });

    expect(image.pixel(100, 100)).toEqual(blue);
  });

  it('refuses more than 50,000,000 image pixels, while another request works', async () => {
    const [large, small] = await Promise.all([
      send(app, {
        url: site.url('/40000'),
        width: 1920,
        height: 1080,
        scale: 3,
        clip: { x: 0, y: 0, width: 1920, height: 5000 },
      }),
      send(app, { url: site.url('/colors') }),
    ]);

    expect(large.status).toBe(413);
    expect(large.body.code).toBe('OUTPUT_TOO_LARGE');
    expect(large.body.message).toMatch(/JPEG.*scale.*smaller area.*fullPage/);
    expect(readImage(small.body).pixel(5, 5)).toEqual(blue);
  });

  it('cuts an area at 16,000 image pixels', async () => {
    const clip = { x: 0, y: 100, width: 10, height: 30_000 };
    const image = await capture('/40000', { width: 400, height: 300, scale: 2.625, clip });

    expect(image.size).toEqual([26, 15_999]);
    expect(image.pixel(5, 130)).toEqual(bandColor(1));
  });
});

describe('format', () => {
  it('refuses a screenshot that is too large for one browser message', async () => {
    site.image('/noise.png', noiseImage(4000, 1000));
    site.page(
      '/noise',
      '<div style="width: 4000px; height: 4000px; background: url(/noise.png)"></div>',
    );
    const clip = { x: 0, y: 0, width: 4000, height: 4000 };
    const response = await send(app, { url: site.url('/noise'), clip });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('OUTPUT_TOO_LARGE');
  }, 20_000);

  it('uses the format and the quality', async () => {
    site.image('/photo.png', noiseImage(640, 400));
    const url = site.page('/photo', '<img src="/photo.png">');
    const take = (body: object) => send(app, { url, ...body });

    const png = await take({ format: 'png' });
    const high = await take({ format: 'jpeg', quality: 90 });
    const low = await take({ format: 'jpeg', quality: 30 });
    const webp = await take({ format: 'webp' });
    const edges = [
      await take({ format: 'jpeg', quality: 1 }),
      await take({ format: 'webp', quality: 100 }),
    ];

    expect([png, high, low, webp, ...edges].map((response) => response.status)).toEqual(
      Array(6).fill(200),
    );
    expect([png, high, low, webp].map((response) => response.headers['content-type'])).toEqual([
      'image/png',
      'image/jpeg',
      'image/jpeg',
      'image/webp',
    ]);
    expect(png.headers['cache-control']).toBe('no-store');
    expect(readImage(png.body).pixel(1000, 700)).toEqual(white);
    expect(high.body.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    expect(low.body.subarray(0, 3).toString('hex')).toBe('ffd8ff');
    expect(webp.body.subarray(8, 12).toString()).toBe('WEBP');
    expect(low.body.length).toBeLessThan(high.body.length);
  });
});
