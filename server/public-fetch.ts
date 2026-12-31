import { lookup } from 'node:dns';
import { BlockList, type LookupFunction, isIPv6 } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(net, bits, 'ipv4');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const tunnelledV6 = new BlockList(); // These can wrap a private IPv4 address.
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]] as const) {
  tunnelledV6.addSubnet(net, bits, 'ipv6');
}

export const isPublicAddress = (ip: string) =>
  isIPv6(ip) ? globalV6.check(ip, 'ipv6') && !tunnelledV6.check(ip, 'ipv6') : !blocked.check(ip, 'ipv4');

/** Checked at connection time, so a name can't pass inspection and then point somewhere private. */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new Error('Not a public address'), '', 0);
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

const agent = new Agent({ connect: { lookup: publicLookup } });

/** For links people paste. Refuses to connect to anything but the public internet. */
export const publicFetch = (url: URL, init: { signal: AbortSignal; headers: Record<string, string> }) =>
  undiciFetch(url, { ...init, redirect: 'manual', dispatcher: agent }) as unknown as Promise<Response>;
