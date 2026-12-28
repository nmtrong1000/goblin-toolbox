/*
 * Node and undici skip the `lookup` option when the host is an IP literal, so publicLookup alone does not
 * protect a socket: a caller that passes it as an option must check a literal with isPublicAddress() first.
 * Public IPv6 addresses are all in 2000::/3; ipaddr.js also calls the rest of the space "unicast".
 */
import dns from 'node:dns';
import ipaddr from 'ipaddr.js';

export function isPublicAddress(address: string) {
  const parsed = ipaddr.parse(address);
  if (parsed instanceof ipaddr.IPv6 && parsed.parts[0] >> 13 !== 1) return false;
  return parsed.range() === 'unicast';
}

export function publicLookup(
  hostname: string,
  options: { all?: boolean },
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | dns.LookupAddress[],
    family?: number,
  ) => void,
) {
  dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) {
      callback(error, '');
      return;
    }
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      callback(Object.assign(new Error('Blocked IP address'), { code: 'EACCES' }), '');
      return;
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}
