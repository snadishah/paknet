// IP and MAC address helpers. IP addresses are kept as unsigned 32-bit numbers.

export const ip = s => {
  if (typeof s === 'number') return s >>> 0;
  const p = String(s).split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
};
export const ipStr = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

export const maskOf = len => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const maskLen = mask => { let n = 0; while (n < 32 && (mask >>> (31 - n)) & 1) n++; return n; };
export const wildcard = len => ipStr(~maskOf(len) >>> 0);
export const netOf = (addr, len) => (addr & maskOf(len)) >>> 0;
export const inNet = (addr, net, len) => netOf(addr, len) === netOf(net, len);

// '198.18.1.0/24' → { net, len }
export const prefix = s => { const [a, l] = s.split('/'); return { net: netOf(ip(a), +l), len: +l }; };
export const prefixStr = (net, len) => `${ipStr(net)}/${len}`;

export const BROADCAST = 0xffffffff;
export const isMulticast = a => (a >>> 28) === 14;
export const ALL_OSPF = ip('224.0.0.5'), ALL_RIP = ip('224.0.0.9');

export const MAC_ALL = 'ff:ff:ff:ff:ff:ff';
export const macBytes = m => m.split(':').map(h => parseInt(h, 16));
// 02:… is the range anyone may use for their own devices (locally administered)
export const makeMac = (device, port) => ['02', '00', '00', (device >> 8) & 255, device & 255, port].map(x => (typeof x === 'string' ? x : x.toString(16).padStart(2, '0'))).join(':');
export const multicastMac = a => '01:00:5e:' + [(a >>> 16) & 127, (a >>> 8) & 255, a & 255].map(x => x.toString(16).padStart(2, '0')).join(':');
// Cisco prints MAC addresses as 0200.0000.0101
export const ciscoMac = m => m.replace(/:/g, '').replace(/(.{4})(?=.)/g, '$1.');
