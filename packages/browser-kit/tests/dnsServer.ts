/*
 * `answer` returns the addresses of a name, [] for a name that does not exist, or undefined to stay silent.
 */
import dgram from 'node:dgram';
import { once } from 'node:events';
import ipaddr from 'ipaddr.js';

export async function startDnsServer(
  answer: (name: string, type: 'A' | 'AAAA') => string[] | undefined,
) {
  const queries: string[] = [];
  const server = dgram.createSocket('udp4', (query, client) => {
    const labels: string[] = [];
    let offset = 12;
    while (query[offset]) {
      labels.push(query.toString('latin1', offset + 1, offset + 1 + query[offset]));
      offset += query[offset] + 1;
    }
    const name = labels.join('.');
    const code = query.readUInt16BE(offset + 1);
    const type = code === 1 ? 'A' : 'AAAA';
    queries.push(`${type} ${name}`);
    const addresses = answer(name, type);
    if (!addresses) return;
    const records = addresses
      .map((address) => Buffer.from(ipaddr.parse(address).toByteArray()))
      .filter((address) => address.length === (type === 'A' ? 4 : 16))
      .map((address) =>
        Buffer.concat([
          Buffer.from([0xc0, 12, 0, code, 0, 1, 0, 0, 0, 0, 0, address.length]),
          address,
        ]),
      );
    const header = Buffer.alloc(12);
    query.copy(header, 0, 0, 2);
    header.writeUInt16BE(addresses.length ? 0x8180 : 0x8183, 2);
    header.writeUInt16BE(1, 4);
    header.writeUInt16BE(records.length, 6);
    server.send(
      Buffer.concat([header, query.subarray(12, offset + 5), ...records]),
      client.port,
      client.address,
    );
  });
  server.bind(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    address: `127.0.0.1:${server.address().port}`,
    queries,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
