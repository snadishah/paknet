// Turns a frame into the exact bytes that would be on the wire, and remembers where every field
// is and what it means, so the packet window can show it the way Wireshark does.
//
// Formats: Ethernet II, 802.1Q (VLAN tag), ARP (RFC 826), IPv4 (RFC 791), ICMP (RFC 792),
// UDP (RFC 768), TCP (RFC 9293), DNS (RFC 1035), DHCP (RFC 2131), RIPv2 (RFC 2453),
// OSPFv2 (RFC 2328), RTP (RFC 3550), BGP-4 (RFC 4271, see bgp.js).
import { ipStr, macBytes, maskOf } from './addr.js';
import { bgpFields } from './bgp.js';

/* ---------- the writer ---------- */
class Writer {
  constructor() { this.b = []; this.layers = []; this.cur = null; }
  get at() { return this.b.length; }
  layer(name, easy) { this.end(); this.cur = { name, easy, start: this.at, len: 0, fields: [] }; this.layers.push(this.cur); return this.cur; }
  end() { if (this.cur) this.cur.len = this.at - this.cur.start; }
  raw(bytes) { for (const x of bytes) this.b.push(x & 255); return this; }
  field(name, value, why, bytes) { const f = { name, value, why, start: this.at, len: bytes.length }; this.cur?.fields.push(f); this.raw(bytes); return f; }
  u8(v, name, show = v, why = '') { return this.field(name, show, why, [v]); }
  u16(v, name, show = v, why = '') { return this.field(name, show, why, [v >> 8, v]); }
  u32(v, name, show = v, why = '') { return this.field(name, show, why, [v >>> 24, v >>> 16, v >>> 8, v]); }
  ip(v, name, why = '') { return this.u32(v, name, ipStr(v), why); }
  mac(v, name, why = '') { return this.field(name, v, why, macBytes(v)); }
  set16(off, v) { this.b[off] = (v >> 8) & 255; this.b[off + 1] = v & 255; }
}

const hex4 = v => '0x' + v.toString(16).padStart(4, '0');

// The Internet checksum: add up the 16-bit words, fold the carries back in, flip the bits (RFC 1071)
export function checksum(bytes, start = 0, end = bytes.length, seed = 0) {
  let sum = seed;
  for (let i = start; i < end; i += 2) sum += (bytes[i] << 8) | (i + 1 < end ? bytes[i + 1] : 0);
  while (sum > 0xffff) sum = (sum & 0xffff) + Math.floor(sum / 65536);
  return ~sum & 0xffff;
}
const pseudo = (src, dst, proto, len) => (src >>> 16) + (src & 0xffff) + (dst >>> 16) + (dst & 0xffff) + proto + len;

/* ---------- the whole frame ---------- */
export const ETHERTYPE = { ip: 0x0800, arp: 0x0806, vlan: 0x8100 };
export const IPPROTO = { icmp: 1, tcp: 6, udp: 17, ospf: 89 };

export function encodeFrame(f) {
  const w = new Writer();
  w.layer('Ethernet', `From one device to the next one only: ${f.src} to ${f.dst}`);
  w.mac(f.dst, 'Destination MAC', f.dst === 'ff:ff:ff:ff:ff:ff' ? 'All ones means everyone on this network.' : 'The next device on the way. It changes at every router.');
  w.mac(f.src, 'Source MAC', 'The device that put this frame on the wire.');
  if (f.vlan) {
    w.u16(ETHERTYPE.vlan, 'VLAN tag', '0x8100', 'A trunk link adds this so the next switch knows the VLAN.');
    w.u16(f.vlan & 0xfff, 'VLAN number', f.vlan, 'Which virtual network this frame belongs to.');
  }
  const type = f.arp ? 'arp' : 'ip';
  w.u16(ETHERTYPE[type], 'Type', `${hex4(ETHERTYPE[type])} (${type === 'ip' ? 'IPv4' : 'ARP'})`, 'What is inside this frame.');
  if (f.arp) arpLayer(w, f.arp); else ipLayer(w, f.ip);
  w.end();
  if (w.at < 60) { w.cur = null; w.raw(new Array(60 - w.at).fill(0)); } // Ethernet's smallest frame (64 bytes with the check at the end)
  const bytes = Uint8Array.from(w.b);
  if (f.flip != null && f.flip < bytes.length * 8) bytes[f.flip >> 3] ^= 128 >> (f.flip & 7); // a bit damaged on the way
  return { bytes, layers: w.layers };
}

function arpLayer(w, a) {
  w.layer('ARP', a.op === 1 ? `Who has ${ipStr(a.tpa)}? Tell ${ipStr(a.spa)}` : `${ipStr(a.spa)} is at ${a.sha}`);
  w.u16(1, 'Hardware type', 'Ethernet'); w.u16(0x0800, 'Protocol type', 'IPv4'); w.u8(6, 'MAC length'); w.u8(4, 'IP length');
  w.u16(a.op, 'Operation', a.op === 1 ? '1 (request)' : '2 (reply)', a.op === 1 ? 'A question to everyone on this network.' : 'The answer, to the one who asked.');
  w.mac(a.sha, 'Sender MAC'); w.ip(a.spa, 'Sender IP');
  w.mac(a.tha, 'Target MAC', a.op === 1 ? 'Empty: this is what we want to know.' : ''); w.ip(a.tpa, 'Target IP');
}

/* ---------- IP ---------- */
export function ipBytes(p) { const w = new Writer(); ipLayer(w, p); w.end(); return Uint8Array.from(w.b); }
// the part after the IP header of a packet that has not been cut up
function bodyOf(p) { const w = new Writer(); bodyLayers(w, p); w.end(); return { b: w.b, layers: w.layers }; }
export const bodyLength = p => bodyOf(p).b.length;

function ipLayer(w, p) {
  const body = bodyOf(p), frag = p.frag, part = frag ? body.b.slice(frag.off, frag.off + frag.len) : body.b;
  const start = w.at, L = w.layer('IP', `${ipStr(p.src)} to ${ipStr(p.dst)}`);
  w.u8(0x45, 'Version and header length', '4, 20 bytes', 'IP version 4, with the usual 20-byte header.');
  w.u8(p.tos || 0, 'Type of service', p.tos ? hex4(p.tos) : 0, 'Routers can use this to let some packets go first.');
  w.u16(20 + part.length, 'Total length', `${20 + part.length} bytes`, 'Header and contents together.');
  w.u16(p.id & 0xffff, 'Identification', hex4(p.id & 0xffff), 'Pieces of one cut-up packet share this number.');
  const mf = frag?.more ? 1 : 0, off = frag ? frag.off / 8 : 0;
  w.u16((p.df ? 0x4000 : 0) | (mf ? 0x2000 : 0) | off, 'Flags and fragment offset', `${p.df ? "don't fragment" : mf ? 'more fragments' : 'none'}, offset ${off * 8}`, frag ? 'Where this piece fits in the original packet.' : 'This packet is whole.');
  w.u8(p.ttl, 'Time to live', p.ttl, 'Each router takes away 1. At 0 the packet is thrown away.');
  const proto = IPPROTO[p.proto];
  w.u8(proto, 'Protocol', `${proto} (${p.proto.toUpperCase()})`, 'Who should open the contents.');
  const c = w.u16(0, 'Header checksum', '', 'Routers check the header with this and drop it if it is damaged.');
  w.ip(p.src, 'Source address', 'Where it started.'); w.ip(p.dst, 'Destination address', 'Where it is going. Routers read this.');
  const sum = checksum(w.b, start, start + 20); w.set16(c.start, sum); c.value = hex4(sum);
  w.end(); L.len = 20;
  const base = w.at;
  if (frag && (frag.off > 0 || frag.more)) { // a piece: its inside cannot be read alone
    w.layer('Data', `Piece of a larger packet: bytes ${frag.off} to ${frag.off + frag.len - 1}`); w.raw(part);
    return;
  }
  w.raw(part);
  for (const l of body.layers) w.layers.push({ ...l, start: l.start + base, fields: l.fields.map(f => ({ ...f, start: f.start + base })) });
  w.cur = null;
}

function bodyLayers(w, p) {
  if (p.proto === 'icmp') icmpLayer(w, p.icmp);
  else if (p.proto === 'udp') udpLayer(w, p, p.udp);
  else if (p.proto === 'tcp') tcpLayer(w, p, p.tcp);
  else if (p.proto === 'ospf') ospfLayer(w, p.ospf);
}

/* ---------- ICMP ---------- */
const ICMP_TEXT = { '0.0': 'Echo reply', '8.0': 'Echo request', '11.0': 'Time exceeded: the TTL reached 0', '3.0': 'Network unreachable', '3.1': 'Host unreachable', '3.3': 'Port unreachable', '3.4': 'Too big, and it may not be cut up', '3.13': 'Blocked by a firewall' };
export const icmpText = i => ICMP_TEXT[`${i.type}.${i.code}`] || `Type ${i.type}, code ${i.code}`;
function icmpLayer(w, i) {
  const start = w.at; w.layer('ICMP', icmpText(i));
  w.u8(i.type, 'Type', `${i.type}`, 'What kind of message this is.'); w.u8(i.code, 'Code');
  const c = w.u16(0, 'Checksum');
  if (i.type === 8 || i.type === 0) {
    w.u16(i.id, 'Identifier', i.id, 'Which ping command this belongs to.'); w.u16(i.seq, 'Sequence number', i.seq, 'Which ping in the row.');
    w.field('Data', `${i.len} bytes`, 'Filler, so the packet has some size.', Array.from({ length: i.len }, (_, k) => 0x61 + (k % 23)));
  } else {
    w.u32(i.type === 3 && i.code === 4 ? i.mtu || 0 : 0, 'Unused');
    w.field('Packet that caused it', `to ${ipStr(i.orig.dst)}`, 'The first bytes of the packet that died, so the sender knows which one.', ipBytes(i.orig).slice(0, 28));
  }
  const sum = checksum(w.b, start, w.at); w.set16(c.start, sum); c.value = hex4(sum);
}

/* ---------- UDP and what rides in it ---------- */
function udpLayer(w, p, u) {
  const start = w.at; w.layer('UDP', `Port ${u.sport} to port ${u.dport}`);
  w.u16(u.sport, 'Source port', u.sport, 'Which program sent it.'); w.u16(u.dport, 'Destination port', u.dport, 'Which program should get it.');
  const l = w.u16(0, 'Length'), c = w.u16(0, 'Checksum', '', 'Wrong if any bit changed on the way.');
  if (u.dns) dnsLayer(w, u.dns); else if (u.dhcp) dhcpLayer(w, u.dhcp); else if (u.rip) ripLayer(w, u.rip); else if (u.rtp) rtpLayer(w, u.rtp);
  else { w.layer('Data', u.note || `${u.len || 0} bytes`); const t = u.text ? [...new TextEncoder().encode(u.text)] : []; w.field('Data', u.text || `${u.len} bytes`, '', [...t, ...new Array(Math.max(0, (u.len || 0) - t.length)).fill(0x70)]); }
  w.end();
  const len = w.at - start; w.set16(l.start, len); l.value = `${len} bytes`;
  const sum = checksum(w.b, start, w.at, pseudo(p.src, p.dst, 17, len)) || 0xffff; w.set16(c.start, sum); c.value = hex4(sum);
}

function rtpLayer(w, r) {
  w.layer('RTP', `Voice, part ${r.seq}`);
  w.u8(0x80, 'Version', 2); w.u8(0, 'Payload type', '0 (telephone voice)'); w.u16(r.seq & 0xffff, 'Sequence number', r.seq, 'The phone uses this to notice a missing piece.');
  w.u32(r.ts >>> 0, 'Timestamp'); w.u32(r.ssrc, 'Source ID', hex4(r.ssrc));
  w.field('Voice', `${r.len} bytes, 20 ms of sound`, '', new Array(r.len).fill(0xff));
}

/* ---------- DNS ---------- */
const RR = { A: 1, NS: 2, CNAME: 5, MX: 15 };
export const RCODE = { 0: 'no error', 2: 'server failure', 3: 'no such name' };
function dnsName(w, name, value, seen, base) {
  const start = w.at, out = []; let rest = name;
  while (rest) {
    if (seen.has(rest)) { const ptr = seen.get(rest); out.push(0xc0 | (ptr >> 8), ptr & 255); return w.field(value, name, '', out); }
    seen.set(rest, start - base + out.length);
    const [label, ...more] = rest.split('.'); out.push(label.length, ...[...label].map(c => c.charCodeAt(0))); rest = more.join('.');
  }
  out.push(0); return w.field(value, name || '<root>', '', out);
}
function dnsLayer(w, d) {
  const base = w.at, seen = new Map();
  w.layer('DNS', d.qr ? (d.rcode ? `Answer: ${RCODE[d.rcode]}` : d.answers.length ? `Answer: ${d.name} is ${d.answers.map(a => a.data).join(', ')}` : `Go and ask ${d.authority[0]?.data}`) : `Question: what is the address of ${d.name}?`);
  w.u16(d.id, 'Transaction ID', hex4(d.id), 'The answer must carry the same number as the question.');
  const flags = (d.qr ? 0x8000 : 0) | (d.aa ? 0x0400 : 0) | (d.rd ? 0x0100 : 0) | (d.ra ? 0x0080 : 0) | (d.rcode || 0);
  w.u16(flags, 'Flags', `${hex4(flags)} ${d.qr ? 'answer' : 'question'}${d.aa ? ', from the owner of the name' : ''}`, d.rd && !d.qr ? 'The asker wants a final answer, not a hint.' : '');
  w.u16(1, 'Questions'); w.u16(d.answers.length, 'Answers'); w.u16(d.authority.length, 'Name servers'); w.u16(d.additional.length, 'Extra records');
  dnsName(w, d.name, 'Name asked', seen, base); w.u16(RR[d.type], 'Type', d.type, d.type === 'A' ? 'A means an IPv4 address.' : ''); w.u16(1, 'Class', 'IN');
  for (const [what, list] of [['Answer', d.answers], ['Name server', d.authority], ['Extra', d.additional]]) for (const r of list) {
    dnsName(w, r.name, what, seen, base); w.u16(RR[r.type], 'Type', r.type); w.u16(1, 'Class', 'IN');
    w.u32(r.ttl, 'Time to live', `${r.ttl} s`, 'How long this answer may be remembered.');
    const l = w.u16(0, 'Data length'), at = w.at;
    if (r.type === 'A') w.ip(r.addr, 'Address'); else { if (r.type === 'MX') w.u16(10, 'Preference'); dnsName(w, r.data, r.type, seen, base); }
    w.set16(l.start, w.at - at); l.value = w.at - at;
  }
}

/* ---------- DHCP ---------- */
export const DHCP_TYPE = { 1: 'Discover', 2: 'Offer', 3: 'Request', 5: 'ACK', 7: 'Release' };
const DHCP_EASY = { 1: 'Is there anyone who can give me an address?', 2: 'You can have this one.', 3: 'Yes please, I take it.', 5: 'It is yours.', 7: 'I do not need it any more.' };
function dhcpLayer(w, d) {
  w.layer('DHCP', `${DHCP_TYPE[d.type]}: ${DHCP_EASY[d.type]}`);
  const server = d.type === 2 || d.type === 5;
  w.u8(server ? 2 : 1, 'Message', server ? 'from the server' : 'from the new device'); w.u8(1, 'Hardware type', 'Ethernet'); w.u8(6, 'MAC length'); w.u8(0, 'Hops');
  w.u32(d.xid, 'Transaction ID', '0x' + d.xid.toString(16)); w.u16(0, 'Seconds'); w.u16(0x8000, 'Flags', 'please answer to everyone', 'The device has no address yet, so it cannot be written to directly.');
  w.ip(0, 'Client address'); w.ip(d.yiaddr || 0, 'Your address', 'The address being offered.'); w.ip(0, 'Next server'); w.ip(0, 'Relay');
  w.mac(d.chaddr, 'Client MAC', 'How the server knows who is asking.'); w.raw(new Array(10 + 64 + 128).fill(0));
  w.field('Magic cookie', 'DHCP', '', [99, 130, 83, 99]);
  const opt = (code, name, show, bytes, why = '') => w.field(`Option ${code}: ${name}`, show, why, [code, bytes.length, ...bytes]);
  const a4 = a => [a >>> 24, (a >>> 16) & 255, (a >>> 8) & 255, a & 255];
  opt(53, 'Type', DHCP_TYPE[d.type], [d.type]);
  if (d.req) opt(50, 'Requested address', ipStr(d.req), a4(d.req));
  if (d.server) opt(54, 'Server', ipStr(d.server), a4(d.server));
  if (server) {
    opt(51, 'Lease', `${d.lease} s`, a4(d.lease), 'How long the device may keep the address.');
    opt(1, 'Subnet mask', ipStr(maskOf(d.masklen)), a4(maskOf(d.masklen)));
    opt(3, 'Router', ipStr(d.gw), a4(d.gw), 'Where to send everything that is not on this network.');
    opt(6, 'DNS server', ipStr(d.dns), a4(d.dns));
  }
  w.raw([255]); const pad = 300 - (w.at - w.cur.start); if (pad > 0) w.raw(new Array(pad).fill(0));
}

/* ---------- RIP ---------- */
function ripLayer(w, r) {
  w.layer('RIP', r.command === 1 ? 'Please send me your table' : `My table: ${r.routes.length} networks and how many hops away they are`);
  w.u8(r.command, 'Command', r.command === 1 ? 'request' : 'response'); w.u8(2, 'Version'); w.u16(0, 'Zero');
  for (const x of r.routes) {
    const start = w.at, f = { name: ipStr(x.net) + '/' + x.len, value: x.metric >= 16 ? '16 hops: cannot be reached' : `${x.metric} hop${x.metric === 1 ? '' : 's'}`, why: x.metric >= 16 ? 'In RIP, 16 means infinity.' : '', start, len: 20 };
    const b4 = v => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    w.raw([0, 2, 0, 0, ...b4(x.net), ...b4(maskOf(x.len)), 0, 0, 0, 0, 0, 0, 0, x.metric]); w.cur.fields.push(f);
  }
}

/* ---------- TCP ---------- */
export const FLAG = { FIN: 1, SYN: 2, RST: 4, PSH: 8, ACK: 16 };
export const flagText = f => Object.entries(FLAG).filter(([, b]) => f & b).map(([n]) => n).reverse().sort((a, b) => ['SYN', 'FIN', 'RST', 'PSH', 'ACK'].indexOf(a) - ['SYN', 'FIN', 'RST', 'PSH', 'ACK'].indexOf(b)).join(', ');
const TCP_EASY = t => (t.flags & FLAG.SYN ? (t.flags & FLAG.ACK ? 'Yes, I hear you. Can you hear me?' : 'Hello, can we talk?') : t.flags & FLAG.RST ? 'No. This connection is closed.' : t.flags & FLAG.FIN ? 'I have nothing more to send.' : t.len ? `Bytes ${t.relSeq} to ${t.relSeq + t.len - 1}` : `I have everything before byte ${t.relAck}`);
function tcpLayer(w, p, t) {
  const start = w.at, syn = t.flags & FLAG.SYN;
  w.layer('TCP', TCP_EASY(t));
  w.u16(t.sport, 'Source port', t.sport, 'Which program sent it.'); w.u16(t.dport, 'Destination port', t.dport, 'Which program should get it.');
  w.u32(t.seq, 'Sequence number', `${t.relSeq} (really ${t.seq})`, 'The number of the first byte in this packet.');
  w.u32(t.ack, 'Acknowledgement number', t.flags & FLAG.ACK ? `${t.relAck} (really ${t.ack})` : 'not used', 'The next byte I am waiting for.');
  const off = syn ? 6 : 5;
  w.u8(off << 4, 'Header length', `${off * 4} bytes`); w.u8(t.flags, 'Flags', flagText(t.flags), 'What this packet does: say hello (SYN), confirm (ACK), say goodbye (FIN).');
  w.u16(Math.min(65535, t.wnd), 'Window', `${Math.min(65535, t.wnd)} bytes`, 'How much more the sender may send before waiting. This is flow control.');
  const c = w.u16(0, 'Checksum', '', 'Wrong if any bit changed on the way.'); w.u16(0, 'Urgent pointer');
  if (syn) w.field('Option: largest segment', `${t.mss} bytes`, 'The most data I can take in one packet.', [2, 4, t.mss >> 8, t.mss]);
  w.end();
  if (t.len) {
    const data = t.stream.bytes(t.off, t.len), piece = t.stream.startsIn(t.off, t.len), proto = t.stream.protoAt(t.off) || 'Data';
    const text = t.stream.text(t.off, t.len), L = w.layer(proto, piece?.easy || piece?.label || `${t.len} bytes of a longer message`), from = w.at;
    if (piece?.msg && piece.len <= t.len) for (const [name, value, why, off, len] of bgpFields(piece.msg)) L.fields.push({ name, value, why, start: from + off, len });
    else if (text) { let o = 0; for (const line of text.split('\r\n').slice(0, 16)) { if (line) { const i = line.indexOf(': '), head = i > 0 && i < 24; L.fields.push({ name: head ? line.slice(0, i) : o ? 'Text' : 'First line', value: (head ? line.slice(i + 2) : line).slice(0, 120), why: head ? HEADER[line.slice(0, i).toLowerCase()] || 'A note for the other side.' : o ? 'What the message says.' : 'The question or the answer itself.', start: from + o, len: line.length }); } o += line.length + 2; } }
    if (piece?.msg || text) w.raw(data); else w.field('Data', `${t.len} bytes`, 'A piece of the file.', data);
  }
  w.end();
  const len = w.at - start, sum = checksum(w.b, start, w.at, pseudo(p.src, p.dst, 6, len)); w.set16(c.start, sum); c.value = hex4(sum);
}

const HEADER = { host: 'One computer can have many websites. This says which one.', 'user-agent': 'Which program is asking.', 'content-type': 'What kind of file this is.', 'content-length': 'How many bytes will follow.', connection: 'Whether to keep this TCP connection for the next file.', server: 'Which program is answering.', from: 'Who wrote the email. Nobody checks this here.', to: 'Who should read it.', subject: 'The title of the email.', location: 'Look there instead.' };

/* ---------- OSPF ---------- */
const OSPF_EASY = { 1: "Hello, I'm still here", 4: 'News about the map of the network', 5: 'I got your news' };
export const ospfText = o => OSPF_EASY[o.type];
function fletcher(b, start, len, at) { // the checksum OSPF uses for each piece of news (RFC 905 annex B)
  let c0 = 0, c1 = 0; for (let i = 0; i < len; i++) { c0 = (c0 + b[start + i]) % 255; c1 = (c1 + c0) % 255; }
  let x = ((len - at - 1) * c0 - c1) % 255; if (x <= 0) x += 255; let y = 510 - c0 - x; if (y > 255) y -= 255; return (x << 8) | y;
}
function lsaHeader(w, l, len) {
  w.u16(Math.min(3600, l.age || 1), 'Age', `${l.age || 1} s`); w.u8(2, 'Options'); w.u8(1, 'Kind', '1 (a router and its links)');
  w.ip(l.router, 'About router', 'The router this news is about.'); w.ip(l.router, 'Written by');
  w.u32(l.seq, 'Version of this news', '0x' + l.seq.toString(16), 'A higher number is newer.');
  const c = w.u16(0, 'Checksum'); w.u16(len, 'Length', `${len} bytes`); return c;
}
function ospfLayer(w, o) {
  const start = w.at; w.layer('OSPF', OSPF_EASY[o.type]);
  w.u8(2, 'Version'); w.u8(o.type, 'Message', { 1: 'Hello', 4: 'Link state update', 5: 'Link state acknowledgement' }[o.type]);
  const l = w.u16(0, 'Length'); w.ip(o.router, 'Router ID', 'Who is speaking.'); w.ip(0, 'Area', 'Area 0 is the backbone.');
  const c = w.u16(0, 'Checksum'); w.u16(0, 'Password type', 'none'); const auth = w.at; w.raw(new Array(8).fill(0));
  if (o.type === 1) {
    w.ip(maskOf(30), 'Network mask'); w.u16(o.hello, 'Hello every', `${o.hello} s`); w.u8(2, 'Options'); w.u8(1, 'Priority'); w.u32(o.dead, 'Gone after', `${o.dead} s`, 'No hello for this long means the neighbour is gone.');
    w.ip(0, 'Designated router'); w.ip(0, 'Backup'); for (const n of o.neighbors) w.ip(n, 'I can hear', 'A router I got a hello from.');
  } else if (o.type === 4) {
    w.u32(o.lsas.length, 'Pieces of news');
    for (const a of o.lsas) {
      const at = w.at, len = 24 + a.links.length * 12, k = lsaHeader(w, a, len);
      w.u16(0, 'Router flags'); w.u16(a.links.length, 'Number of links');
      for (const x of a.links) { const s = w.at; w.ip(x.id, x.type === 1 ? 'Link to router' : 'Network'); w.ip(x.data, x.type === 1 ? 'Through my interface' : 'Mask'); w.u8(x.type, 'Link type', x.type === 1 ? 'router to router' : 'a network of computers'); w.u8(0, 'TOS'); w.u16(x.cost, 'Cost', x.cost, 'Lower is better. Dijkstra adds these up.'); void s; }
      const sum = fletcher(w.b, at + 2, len - 2, 14); w.set16(k.start, sum); k.value = hex4(sum);
    }
  } else for (const a of o.lsas) { const at = w.at, len = 24 + a.links.length * 12, k = lsaHeader(w, a, len); const full = new Writer(); const kk = lsaHeader(full, a, len); full.u16(0); full.u16(a.links.length); for (const x of a.links) { full.u32(x.id); full.u32(x.data); full.u8(x.type); full.u8(0); full.u16(x.cost); } const sum = fletcher(full.b, 2, len - 2, 14); void kk; void at; w.set16(k.start, sum); k.value = hex4(sum); }
  w.end();
  const len = w.at - start; w.set16(l.start, len); l.value = `${len} bytes`;
  const sum = checksum(w.b.slice(start, auth).concat(w.b.slice(auth + 8)), 0, len - 8); w.set16(c.start, sum); c.value = hex4(sum);
}

/* ---------- sizes without building the bytes (used for every packet the simulator moves) ---------- */
export function ipLength(p) {
  if (p.frag) return 20 + p.frag.len;
  if (p._len) return p._len;
  let n;
  if (p.proto === 'tcp') n = 20 + (p.tcp.flags & FLAG.SYN ? 4 : 0) + p.tcp.len;
  else if (p.proto === 'icmp' && (p.icmp.type === 8 || p.icmp.type === 0)) n = 8 + p.icmp.len;
  else if (p.proto === 'udp' && p.udp.rtp) n = 8 + 12 + p.udp.rtp.len;
  else if (p.proto === 'udp' && p.udp.len != null) n = 8 + Math.max(p.udp.len, p.udp.text ? new TextEncoder().encode(p.udp.text).length : 0);
  else n = bodyLength(p);
  return (p._len = 20 + n);
}
export const frameLength = f => Math.max(60, 14 + (f.vlan ? 4 : 0) + (f.arp ? 28 : ipLength(f.ip)));
