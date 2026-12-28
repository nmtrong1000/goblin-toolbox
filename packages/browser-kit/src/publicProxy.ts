/*
 * The addresses are checked once and handed to the socket, so a second DNS answer is never used.
 * An IP literal must be checked here: Node skips the `lookup` option of a socket for it.
 * dns.lookup is not used: it has no timeout and blocks one of four threads that all requests share, so one
 * page with slow host names would stop every other page.
 * A page behind CONNECT never sees the 403 or 502, only a failed tunnel, so callers ask isBlocked().
 * transfer-encoding is not dropped with the other hop-by-hop headers: Node frames the body from it.
 */
import type { LookupAddress } from 'node:dns';
import { Resolver } from 'node:dns/promises';
import { once } from 'node:events';
import http from 'node:http';
import net, { type AddressInfo, type Socket } from 'node:net';
import type { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { isPublicAddress } from '#/publicLookup.ts';

const maxAnswerBytes = 100 * 1024 * 1024;
const hopByHopHeaders = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'upgrade',
];

export async function startPublicProxy({
  allowHosts = [],
  dnsServers,
}: { allowHosts?: string[]; dnsServers?: string[] } = {}) {
  const blocked = new Set<string>();
  const clients = new Set<Socket>();
  const resolver = new Resolver({ timeout: 1000, tries: 2 });
  if (dnsServers) resolver.setServers(dnsServers);
  let answerBytes = 0;

  async function findAddresses(url: URL) {
    const host = bareHost(url);
    if (net.isIP(host)) return [{ address: host, family: net.isIP(host) }];
    if (/(^|\.)localhost\.?$/.test(host)) return [{ address: '127.0.0.1', family: 4 }];
    const [ipv4, ipv6] = await Promise.all([
      resolver.resolve4(host).catch(() => []),
      resolver.resolve6(host).catch(() => []),
    ]);
    return [
      ...ipv4.map((address) => ({ address, family: 4 })),
      ...ipv6.map((address) => ({ address, family: 6 })),
    ];
  }

  async function isPrivate(url: string) {
    return hasPrivate(await findAddresses(new URL(url)));
  }

  async function connect(target: URL, client: Writable) {
    const address = hostPort(target);
    const addresses = await findAddresses(target);
    if (!allowHosts.includes(address) && hasPrivate(addresses)) {
      blocked.add(address);
      throw new Error('Blocked IP address');
    }
    if (!addresses.length || client.destroyed) throw new Error('No address or no client');
    const socket = net.connect({
      host: bareHost(target),
      port: Number(address.slice(address.lastIndexOf(':') + 1)),
      allowHalfOpen: true,
      autoSelectFamily: true,
      lookup: (_host, _options, callback) => callback(null, addresses),
    });
    client.once('close', () => socket.destroy());
    await new Promise<void>((resolve, reject) => {
      socket.on('error', reject);
      socket.once('close', () => reject(new Error('The connection closed')));
      socket.once('connect', resolve);
    });
    return socket;
  }

  function countAnswer(data: Buffer) {
    answerBytes += data.length;
    if (answerBytes > maxAnswerBytes) void close();
  }

  function close() {
    return new Promise<void>((resolve) => {
      server.close(() => resolve());
      resolver.cancel();
      for (const client of clients) client.destroy();
    });
  }

  const failureStatus = (url = '') =>
    URL.canParse(url) && blocked.has(hostPort(new URL(url))) ? 403 : 502;

  const server = http.createServer(async (request, response) => {
    try {
      const target = new URL(request.url ?? '');
      const socket = await connect(target, response);
      const outgoing = http.request({
        createConnection: () => socket,
        method: request.method,
        path: `${target.pathname}${target.search}`,
        headers: endToEndHeaders(request),
      });
      request.pipe(outgoing);
      const incoming = await new Promise<http.IncomingMessage>((resolve, reject) => {
        outgoing.once('response', resolve);
        outgoing.on('error', reject);
        outgoing.once('close', () => reject(new Error('No response')));
      });
      response.writeHead(
        incoming.statusCode ?? 502,
        incoming.statusMessage,
        endToEndHeaders(incoming),
      );
      incoming.on('data', countAnswer);
      await pipeline(incoming, response);
    } catch {
      if (response.headersSent) response.destroy();
      else {
        const status = failureStatus(request.url);
        response.writeHead(status, http.STATUS_CODES[status]).end();
      }
    }
  });

  server.on('connection', (client) => {
    clients.add(client);
    client.once('close', () => clients.delete(client));
  });

  server.on('connect', async (request, client, head) => {
    const url = `http://${request.url}`;
    client.on('error', () => client.destroy());
    try {
      const socket = await connect(new URL(url), client);
      socket.on('error', () => client.destroy());
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      socket.write(head);
      socket.on('data', countAnswer);
      socket.pipe(client);
      client.pipe(socket);
    } catch {
      const status = failureStatus(url);
      client.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\n\r\n`);
      client.resume();
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    isBlocked: (url: string) => blocked.has(hostPort(new URL(url))),
    isPrivate,
    isOverLimit: () => answerBytes > maxAnswerBytes,
    close,
  };
}

function hasPrivate(addresses: LookupAddress[]) {
  return addresses.some(({ address }) => !isPublicAddress(address));
}

function bareHost({ hostname }: URL) {
  return hostname.replace(/^\[|\]$/g, '');
}

function hostPort({ protocol, hostname, port }: URL) {
  return `${hostname}:${port || (['https:', 'wss:'].includes(protocol) ? 443 : 80)}`;
}

function endToEndHeaders({ headers, rawHeaders }: http.IncomingMessage) {
  const dropped = [
    ...hopByHopHeaders,
    ...(headers.connection ?? '').toLowerCase().split(/\s*,\s*/),
  ];
  return rawHeaders.filter(
    (_value, index) => !dropped.includes(rawHeaders[index - (index % 2)].toLowerCase()),
  );
}
