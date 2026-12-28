import { once } from 'node:events';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareImages } from '#/integrations/images.ts';

const publicImage = '![a](http://93.184.216.34/a.png)';
const requests: string[] = [];
let redirect: string | undefined;
let listener: http.Server;

beforeEach(async () => {
  requests.length = 0;
  redirect = undefined;
  listener = http.createServer((request, response) => {
    requests.push(`${request.headers.host}${request.url}`);
    if (redirect && request.url === '/a.png') {
      response.writeHead(302, { location: redirect }).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'image/png' }).end('image');
  });
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address() as AddressInfo;
  const connect = net.connect;
  vi.spyOn(net, 'connect').mockImplementation((() => connect(port, '127.0.0.1')) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  listener.close();
});

describe('images on an IP address', () => {
  const privateUrls = [
    'http://127.0.0.1/secret.png',
    'http://169.254.169.254/secret.png',
    'http://[::1]/secret.png',
    'http://[::ffff:127.0.0.1]/secret.png',
    'http://2130706433/secret.png',
  ];

  it.each(privateUrls)('never connects to %s', async (url) => {
    expect(await prepareImages(`![a](${url})`)).toBe('![a](blocked-image:)');
    expect(requests).toEqual([]);
  });

  it.each(privateUrls)('never follows a redirect to %s', async (url) => {
    redirect = url;

    expect(await prepareImages(publicImage)).toBe('![a](blocked-image:)');
    expect(requests).toEqual(['93.184.216.34/a.png']);
  });

  it('still loads an image from a public IP address', async () => {
    expect(await prepareImages(publicImage)).toBe('![a](data:image/png;base64,aW1hZ2U=)');
    expect(requests).toEqual(['93.184.216.34/a.png']);
  });
});
