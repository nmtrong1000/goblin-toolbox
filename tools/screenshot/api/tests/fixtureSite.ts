import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '@goblin/server-kit';
import { getBrowser } from '@goblin/browser-kit';
import { PNG } from 'pngjs';
import request from 'supertest';
import { createToolRouter } from '#/routes/tool.ts';

export const apiPath = '/api/tools/screenshot';
export type Color = [red: number, green: number, blue: number];
export const red: Color = [255, 0, 0];
export const green: Color = [0, 128, 0];
export const blue: Color = [0, 0, 255];
export const magenta: Color = [255, 0, 255];
export const white: Color = [255, 255, 255];

type Settings = Parameters<typeof createToolRouter>[0];

export async function startSite() {
  const routes = new Map<string, http.RequestListener>();
  const requests: string[] = [];
  const server = http.createServer((incoming, response) => {
    requests.push(incoming.url ?? '');
    const route = routes.get((incoming.url ?? '').split('?')[0]);
    if (route) route(incoming, response);
    else response.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const host = `127.0.0.1:${port}`;

  return {
    host,
    port,
    requests,
    url: (path: string) => `http://${host}${path}`,
    serve: (path: string, handler: http.RequestListener) => void routes.set(path, handler),
    page(path: string, body: string, head = viewportTag) {
      routes.set(path, (_incoming, response) => sendPage(response, body, head));
      return `http://${host}${path}`;
    },
    image(path: string, image: Buffer, delayMs = 0) {
      routes.set(path, (_incoming, response) => {
        response.setHeader('content-type', 'image/png');
        setTimeout(() => response.end(image), delayMs);
      });
    },
    app: (settings: Settings = {}) => createApi({ allowHosts: [host], ...settings }),
    openConnections: () =>
      new Promise<number>((resolve) => server.getConnections((_error, count) => resolve(count))),
    async close() {
      server.close();
      server.closeAllConnections();
      await once(server, 'close');
    },
  };
}

export type Site = Awaited<ReturnType<typeof startSite>>;

const viewportTag = '<meta name="viewport" content="width=device-width, initial-scale=1">';

export function sendPage(response: http.ServerResponse, body: string, head = viewportTag) {
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end(`<!doctype html>${head}<style>body { margin: 0 }</style>${body}`);
}

export const createApi = (settings: Settings) =>
  createApp({
    slug: 'screenshot',
    routes: [{ path: apiPath, router: createToolRouter(settings) }],
  });

export const send = (app: ReturnType<typeof createApi>, body: object) =>
  request(app).post(apiPath).send(body);

export function solidImage(width: number, height: number, [r, g, b]: Color) {
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) png.data.set([r, g, b, 255], index);
  return PNG.sync.write(png);
}

export function gradientImage(width: number, height: number) {
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data.set([0, (index >> 7) & 127, 128, 255], index);
  }
  return PNG.sync.write(png);
}

export function noiseImage(width: number, height: number) {
  const png = new PNG({ width, height });
  let seed = 1;
  for (let index = 0; index < png.data.length; index += 1) {
    seed = (seed * 48271) % 2147483647;
    png.data[index] = index % 4 === 3 ? 255 : seed & 255;
  }
  return PNG.sync.write(png);
}

export function readImage(body: Buffer) {
  const { width, height, data } = PNG.sync.read(body);
  const pixel = (x: number, y: number) => {
    const start = (Math.floor(y) * width + Math.floor(x)) * 4;
    return [...data.subarray(start, start + 3)];
  };
  const corners = () => [
    pixel(0, 0),
    pixel(width - 1, 0),
    pixel(0, height - 1),
    pixel(width - 1, height - 1),
    pixel(width / 2, height / 2),
  ];
  return { width, height, size: [width, height], pixel, corners };
}

export const css = ([r, g, b]: Color) => `rgb(${r} ${g} ${b})`;

export const bandColor = (index: number): Color => [index % 256, (index * 7) % 256, index >> 8];

export const bands = (height: number, width = '100%') =>
  Array.from(
    { length: height / 100 },
    (_value, index) =>
      `<div style="width: ${width}; height: 100px; background: ${css(bandColor(index))}"></div>`,
  ).join('');

export const openBrowser = () => getBrowser({ untrustedPages: true });
