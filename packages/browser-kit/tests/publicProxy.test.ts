import { once } from 'node:events';
import http from 'node:http';
import net, {
  type AddressInfo,
  type LookupFunction,
  type Socket,
  type TcpNetConnectOpts,
} from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicLookup, startPublicProxy } from '@goblin/browser-kit';
import { startDnsServer } from '#tests/dnsServer.ts';

const publicAddress = { address: '93.184.216.34', family: 4 };
const publicAddress6 = { address: '2606:4700::1111', family: 6 };
const cleanups: Array<() => unknown> = [];

afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe('private targets', () => {
  const targets = [
    '127.0.0.1',
    '169.254.169.254',
    '10.0.0.5',
    '[::1]',
    '[::ffff:127.0.0.1]',
    '[::7f00:1]',
    '[4000::1]',
    'localhost',
    'app.localhost',
    'localhost.',
    '0.0.0.0',
    '2130706433',
  ];

  it.each(targets)('refuses %s over HTTP and CONNECT without connecting', async (host) => {
    const proxy = await startProxy();
    const connect = vi.spyOn(net, 'connect');

    const response = await get(proxy.url, `http://${host}/`);
    const tunnel = await openTunnel(proxy.url, `${host}:443`);

    expect([response.status, tunnel.status]).toEqual([403, 403]);
    expect(connect).not.toHaveBeenCalled();
    expect(proxy.isBlocked(`http://${host}/any/path`)).toBe(true);
    expect(proxy.isBlocked(`https://${host}/`)).toBe(true);
    expect(proxy.isBlocked(`wss://${host}/`)).toBe(true);
    expect(proxy.isBlocked('http://other.example/')).toBe(false);
  });

  it.each([
    ['only a private address', ['10.0.0.5']],
    ['one public and one private address', ['93.184.216.34', '10.0.0.5']],
    ['a public IPv4 and a private IPv6 address', ['93.184.216.34', 'fd00::1']],
  ])('refuses a host name with %s', async (_name, addresses) => {
    const { proxy } = await startProxyWithDns(() => addresses);
    const connect = vi.spyOn(net, 'connect');

    const response = await get(proxy.url, 'http://site.example/');
    const tunnel = await openTunnel(proxy.url, 'site.example:443');

    expect([response.status, tunnel.status]).toEqual([403, 403]);
    expect(connect).not.toHaveBeenCalled();
    expect(proxy.isBlocked('http://site.example/')).toBe(true);
  });

  it('refuses a redirect from an allowed page to a private address', async () => {
    const secret = await startServer((_request, response) => response.end('secret'));
    const page = await startServer((_request, response) => {
      response.writeHead(302, { location: `http://${secret}/` }).end();
    });
    const proxy = await startProxy({ allowHosts: [page] });

    const redirect = await get(proxy.url, `http://${page}/`);
    expect(redirect.status).toBe(302);
    const target = await get(proxy.url, String(redirect.headers.location));

    expect(target).toMatchObject({ status: 403, body: '' });
    expect(proxy.isBlocked(`http://${page}/`)).toBe(false);
    expect(proxy.isBlocked(`http://${secret}/`)).toBe(true);
  });

  it.each(['HTTP', 'CONNECT'])('connects over %s to the checked address only', async (kind) => {
    const fixture = await startServer((_request, response) => response.end('public'));
    let answered = false;
    const { proxy, queries } = await startProxyWithDns((_name, type) => {
      if (type === 'AAAA') return [];
      if (answered) return ['10.0.0.5'];
      answered = true;
      return [publicAddress.address];
    });
    const connected = redirectConnections(fixture);

    const { status } =
      kind === 'HTTP'
        ? await get(proxy.url, 'http://rebind.example/')
        : await openTunnel(proxy.url, 'rebind.example:443');

    expect(status).toBe(200);
    expect(queries.sort()).toEqual(['A rebind.example', 'AAAA rebind.example']);
    expect(connected).toEqual([[publicAddress]]);
  });

  it.each([publicAddress, publicAddress6])(
    'connects to a host with only $address',
    async (only) => {
      const fixture = await startServer((_request, response) => response.end('public'));
      const { proxy } = await startProxyWithDns(() => [only.address]);
      const connected = redirectConnections(fixture);

      expect((await get(proxy.url, 'http://site.example/')).status).toBe(200);
      expect(connected).toEqual([[only]]);
    },
  );

  it('isPrivate() decides by name or by DNS', async () => {
    const { proxy, queries } = await startProxyWithDns((name) =>
      name === 'intranet.example' ? ['10.0.0.5'] : ['93.184.216.34'],
    );

    expect(await proxy.isPrivate('http://127.0.0.1:22/')).toBe(true);
    expect(await proxy.isPrivate('http://[::1]:22/')).toBe(true);
    expect(await proxy.isPrivate('http://localhost:22/')).toBe(true);
    expect(await proxy.isPrivate('http://93.184.216.34:22/')).toBe(false);
    expect(queries).toEqual([]);
    expect(await proxy.isPrivate('http://intranet.example:22/')).toBe(true);
    expect(await proxy.isPrivate('http://site.example:22/')).toBe(false);
  });

  it('publicLookup gives an error for a private address', async () => {
    const error = await new Promise((resolve) => publicLookup('localhost', {}, resolve));

    expect(error).toMatchObject({ code: 'EACCES' });
  });
});

describe('a DNS server that never answers', () => {
  it('does not slow down other hosts and gives up after a few seconds', async () => {
    const fixture = await startServer((_request, response) => response.end('healthy'));
    const slow = await startProxyWithDns(() => undefined);
    const healthy = await startProxyWithDns(() => [publicAddress.address]);
    redirectConnections(fixture);
    const startedAt = performance.now();
    const pending = Array.from({ length: 60 }, (_value, index) =>
      get(slow.proxy.url, `http://slow${index}.example/`),
    );
    await vi.waitFor(() => expect(slow.queries.length).toBeGreaterThanOrEqual(120));

    expect((await get(healthy.proxy.url, 'http://site.example/')).body).toBe('healthy');
    expect(performance.now() - startedAt).toBeLessThan(1000);
    expect((await Promise.all(pending)).every(({ status }) => status === 502)).toBe(true);
    expect(performance.now() - startedAt).toBeLessThan(6000);
  }, 15_000);

  it('close() cancels the open queries', async () => {
    const { proxy, queries } = await startProxyWithDns(() => undefined);
    const answer = proxy.isPrivate('http://slow.example/');
    await vi.waitFor(() => expect(queries.length).toBeGreaterThanOrEqual(2));
    const startedAt = performance.now();
    await proxy.close();

    expect(await answer).toBe(false);
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

describe('size limit', () => {
  it.each(['HTTP', 'CONNECT'])('closes the proxy after 100 MB over %s', async (kind) => {
    const chunk = Buffer.alloc(1024 * 1024);
    const fixture = await startServer((_request, response) => {
      const send = () => {
        while (!response.destroyed && response.write(chunk));
      };
      response.on('drain', send);
      send();
    });
    const proxy = await startProxy({ allowHosts: [fixture] });
    const { socket: other } = await openTunnel(proxy.url, fixture);
    const otherClosed = once(other, 'close');
    expect(proxy.isOverLimit()).toBe(false);

    let source: AsyncIterable<Buffer>;
    if (kind === 'HTTP') {
      const request = http.get({ ...proxyAddress(proxy.url), path: `http://${fixture}/` });
      [source] = (await once(request, 'response')) as [http.IncomingMessage];
    } else {
      const { socket } = await openTunnel(proxy.url, fixture);
      socket.write('GET / HTTP/1.1\r\nhost: x\r\n\r\n');
      source = socket;
    }
    let size = 0;
    const read = async () => {
      for await (const part of source) {
        size += part.length;
        if (size > 150e6) return;
      }
    };
    await read().catch(() => undefined);

    expect(size).toBeGreaterThan(90e6);
    expect(size).toBeLessThanOrEqual(100 * 1024 * 1024);
    await otherClosed;
    expect(proxy.isOverLimit()).toBe(true);
    await expect(get(proxy.url, `http://${fixture}/`)).rejects.toThrow('ECONNREFUSED');
  });
});

describe('allowed targets', () => {
  it('returns status, headers and body unchanged and drops hop-by-hop headers', async () => {
    let received: http.IncomingMessage | undefined;
    const body = Buffer.alloc(3_000_000, 'x');
    const fixture = await startServer((request, response) => {
      received = request;
      response.writeHead(
        418,
        'Short',
        [
          ['Set-Cookie', 'a=1'],
          ['Set-Cookie', 'b=2'],
          ['Connection', 'X-Private'],
          ['X-Private', '1'],
          ['X-Public', '1'],
        ].flat(),
      );
      response.end(body);
    });
    const proxy = await startProxy({ allowHosts: [fixture] });

    const response = await get(proxy.url, `http://${fixture}/path?q=1`, {
      'proxy-connection': 'keep-alive',
      'x-kept': '1',
    });

    expect(response).toMatchObject({ status: 418, statusText: 'Short' });
    expect(response.headers).toMatchObject({ 'set-cookie': ['a=1', 'b=2'], 'x-public': '1' });
    expect(response.headers).not.toHaveProperty('x-private');
    expect(response.body.length).toBe(body.length);
    expect(received?.url).toBe('/path?q=1');
    expect(received?.headers).toMatchObject({ host: fixture, 'x-kept': '1' });
    expect(received?.headers).not.toHaveProperty('proxy-connection');
  });

  it('forwards a request body', async () => {
    const fixture = await startServer((request, response) => request.pipe(response));
    const proxy = await startProxy({ allowHosts: [fixture] });

    const request = http.request({
      ...proxyAddress(proxy.url),
      method: 'POST',
      path: `http://${fixture}/`,
    });
    request.end('posted');

    expect(await readResponse(request)).toMatchObject({ status: 200, body: 'posted' });
  });

  it('tunnels bytes both ways and keeps all data when the target ends first', async () => {
    const payload = Buffer.alloc(3_000_000, 'y');
    const fixture = await startTcp((socket) => socket.once('data', () => socket.end(payload)));
    const proxy = await startProxy({ allowHosts: [fixture] });

    const { status, socket } = await openTunnel(proxy.url, fixture);
    socket.write('hello');
    let size = 0;
    for await (const chunk of socket) size += chunk.length;

    expect(status).toBe(200);
    expect(size).toBe(payload.length);
  });

  it('answers 502 when the target refuses, does not resolve or breaks HTTP', async () => {
    const closed = await startTcp(() => undefined);
    await cleanups.pop()?.();
    const reset = await startTcp((socket) => socket.once('data', () => socket.resetAndDestroy()));
    const badStatus = await startTcp((socket) =>
      socket.once('data', () => socket.end('HTTP/1.1 200 a\u0001b\r\ncontent-length: 0\r\n\r\n')),
    );
    const upgrade = await startTcp((socket) =>
      socket.once('data', () =>
        socket.write('HTTP/1.1 101 Switching\r\nupgrade: x\r\nconnection: upgrade\r\n\r\n'),
      ),
    );
    const proxy = await startProxy({ allowHosts: [closed, reset, badStatus, upgrade] });

    for (const target of [closed, reset, badStatus, upgrade]) {
      expect((await get(proxy.url, `http://${target}/`)).status).toBe(502);
    }
    expect((await openTunnel(proxy.url, closed)).status).toBe(502);
    const missing = await startProxyWithDns(() => []);
    expect((await get(missing.proxy.url, 'http://missing.example/')).status).toBe(502);
    expect((await openTunnel(missing.proxy.url, 'missing.example:443')).status).toBe(502);
    expect(missing.proxy.isBlocked('http://missing.example/')).toBe(false);
  });

  it('survives a reset in the middle of a body and of a tunnel', async () => {
    const http = await startTcp((socket) =>
      socket.once('data', () =>
        socket.write('HTTP/1.1 200 OK\r\ncontent-length: 100\r\n\r\npart', () =>
          setTimeout(() => socket.resetAndDestroy(), 20),
        ),
      ),
    );
    const raw = await startTcp((socket) => socket.once('data', () => socket.resetAndDestroy()));
    const proxy = await startProxy({ allowHosts: [http, raw] });

    await expect(get(proxy.url, `http://${http}/`)).rejects.toThrow('aborted');
    const { socket } = await openTunnel(proxy.url, raw);
    socket.on('error', () => undefined);
    socket.write('hello');
    await once(socket, 'close');

    expect((await get(proxy.url, 'http://127.0.0.1/')).status).toBe(403);
  });

  it('closes the target connection when the client leaves', async () => {
    const closed: Array<Promise<unknown>> = [];
    const fixture = await startTcp((socket) => {
      socket.resume();
      closed.push(once(socket, 'close'));
    });
    const proxy = await startProxy({ allowHosts: [fixture] });

    const request = http.get({ ...proxyAddress(proxy.url), path: `http://${fixture}/` });
    request.on('error', () => undefined);
    const { socket } = await openTunnel(proxy.url, fixture);
    await vi.waitFor(() => expect(closed).toHaveLength(2));
    request.destroy();
    socket.destroy();

    await Promise.all(closed);
  });

  it('close() ends open tunnels, open requests and the server', async () => {
    const closed: Array<Promise<unknown>> = [];
    const fixture = await startTcp((socket) => {
      socket.resume();
      closed.push(once(socket, 'close'));
    });
    const proxy = await startProxy({ allowHosts: [fixture] });
    const { socket } = await openTunnel(proxy.url, fixture);
    const pending = get(proxy.url, `http://${fixture}/`);
    pending.catch(() => undefined);
    await vi.waitFor(() => expect(closed).toHaveLength(2));

    const ended = once(socket, 'close');
    await proxy.close();

    await Promise.all([ended, ...closed]);
    await expect(pending).rejects.toThrow();
    await expect(get(proxy.url, `http://${fixture}/`)).rejects.toThrow('ECONNREFUSED');
  });
});

async function startProxy(options?: Parameters<typeof startPublicProxy>[0]) {
  const proxy = await startPublicProxy(options);
  cleanups.push(proxy.close);
  return proxy;
}

async function startServer(handler: http.RequestListener) {
  return listen(http.createServer(handler));
}

async function startTcp(handler: (socket: Socket) => unknown) {
  return listen(
    net.createServer((socket) => {
      socket.on('error', () => undefined);
      handler(socket);
    }),
  );
}

async function listen(server: net.Server) {
  const sockets = new Set<Socket>();
  server.on('connection', (socket) => sockets.add(socket));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  cleanups.push(() => {
    server.close();
    for (const socket of sockets) socket.destroy();
    return once(server, 'close');
  });
  return `127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function startProxyWithDns(answer: Parameters<typeof startDnsServer>[0]) {
  const server = await startDnsServer(answer);
  cleanups.push(server.close);
  const proxy = await startProxy({ dnsServers: [server.address] });
  return { proxy, queries: server.queries };
}

function redirectConnections(fixture: string) {
  const realConnect = net.connect;
  const connected: unknown[] = [];
  vi.spyOn(net, 'connect').mockImplementation(((options: TcpNetConnectOpts) => {
    (options.lookup as LookupFunction)(options.host ?? '', { all: true }, (_error, addresses) =>
      connected.push(addresses),
    );
    const [host, port] = fixture.split(':');
    return realConnect({ host, port: Number(port) });
  }) as never);
  return connected;
}

function proxyAddress(proxyUrl: string) {
  const { hostname, port } = new URL(proxyUrl);
  return { host: hostname, port: Number(port), agent: false as const };
}

function get(proxyUrl: string, url: string, headers: http.OutgoingHttpHeaders = {}) {
  return readResponse(
    http.get({
      ...proxyAddress(proxyUrl),
      path: url,
      headers: { host: new URL(url).host, ...headers },
    }),
  );
}

async function readResponse(request: http.ClientRequest) {
  const [response]: http.IncomingMessage[] = await once(request, 'response');
  let body = '';
  for await (const chunk of response) body += chunk;
  const { statusCode: status, statusMessage: statusText, headers } = response;
  return { status, statusText, headers, body };
}

async function openTunnel(proxyUrl: string, target: string) {
  const request = http.request({ ...proxyAddress(proxyUrl), method: 'CONNECT', path: target });
  request.end();
  const [response, socket]: [http.IncomingMessage, Socket] = (await once(
    request,
    'connect',
  )) as never;
  cleanups.push(() => socket.destroy());
  return { status: response.statusCode, socket };
}
