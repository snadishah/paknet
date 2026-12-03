// Short names for things many scenarios need.
import { FLAG } from '../net/encode.js';
import { BROADCAST, ip } from '../net/addr.js';

export const isPing = f => f.ip?.icmp?.type === 8, isReply = f => f.ip?.icmp?.type === 0, isSorry = f => f.ip?.icmp && f.ip.icmp.type !== 8 && f.ip.icmp.type !== 0;
export const isDns = f => !!f.ip?.udp?.dns, isQuery = f => isDns(f) && !f.ip.udp.dns.qr, isAnswer = f => isDns(f) && f.ip.udp.dns.qr, isArp = f => !!f.arp, isDhcp = f => !!f.ip?.udp?.dhcp, isOspf = f => f.ip?.proto === 'ospf', isRip = f => !!f.ip?.udp?.rip, isTcp = f => f.ip?.proto === 'tcp' && !f.ip.tcp.stream?.startsIn(0, 1)?.msg;
export const isSyn = f => f.ip?.tcp && f.ip.tcp.flags & FLAG.SYN && !(f.ip.tcp.flags & FLAG.ACK), isSynAck = f => f.ip?.tcp && f.ip.tcp.flags & FLAG.SYN && f.ip.tcp.flags & FLAG.ACK, isFin = f => f.ip?.tcp && f.ip.tcp.flags & FLAG.FIN;
export const says = t => f => f.ip?.tcp?.len > 0 && !!f.ip.tcp.stream.startsIn(f.ip.tcp.off, f.ip.tcp.len)?.label?.startsWith(t), isGet = says('GET'), isOk = says('HTTP/1.1 200');
export const isBgpNews = f => says('UPDATE')(f);
export const ms = v => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en')) + ' ms', sec = v => (v / 1000).toFixed(1) + ' seconds';
// the first packet of a kind that went out or came in where we listen, and when
export const entry = (x, test, way = null) => x.app.capture.list.find(e => test(e.frame) && (!way || e.way === way));
export const gap = (x, a, b) => { const p = entry(x, a), q = p && x.app.capture.list.find(e => e.at > p.at && b(e.frame)); return q ? q.at - p.at : 0; };

// a steady stream of UDP packets, as from a camera; returns { stop }
export function stream(x, from, to, mbps, { len = 1000, port = 4000 } = {}) { const a = x.dev[from], b = x.dev[to], s = { sent: 0, got: 0 }; b.bind(port, () => { s.got++; }); const t = x.sim.every((len + 66) * 8 / (mbps * 1000), () => { s.sent++; a.sendUdp(b.card.ip, port, port, { len }); }); s.stop = () => t.stop(); return s; }
// how much of a cable's speed is used right now, over the last moment
export function meter(x, key) { const l = x.net.link(key); let t = x.sim.now, b = [l.dir[0].bytes, l.dir[1].bytes], v = [0, 0]; return () => { const dt = x.sim.now - t; if (dt > 120) { v = l.dir.map((d, i) => (d.bytes - b[i]) * 8 / dt / 1000); b = l.dir.map(d => d.bytes); t = x.sim.now; } return v; }; }
// the cables between two computers, the way packets go now
export function way(x, from, to) { const net = x.net, keys = []; let d = net.dev[from], dst = ip(to) ?? net.dev[to].card?.ip ?? net.dev[to].ports[0].ip, n = 0; const home = r => net.links.filter(l => l.kind !== 'lan' && (l.a.device === r || l.b.device === r)); while (d && n++ < 24) { if (d.lookup) { const r = d.lookup(dst); if (!r?.port?.link) break; const l = r.port.link; if (l.kind !== 'lan') keys.push(l.key); const o = l.other(r.port).device; if (o.lookup && r.via == null && !o.ports.some(p => p.ip === dst) && !o.statics) break; d = r.via == null ? null : Object.values(net.dev).find(q => q.lookup && q.ports.some(p => p.ip === r.via)); } else d = Object.values(net.dev).find(q => q.lookup && q.ports.some(p => p.ip === d.gw)); } void home; return keys; }
// watch how much arrives at a computer: [[ms, Mbit/s], …]
export function speedOf(x, conns, every = 100) { const out = conns.map(() => []), last = conns.map(() => 0), t = x.sim.every(every, () => conns.forEach((c, i) => { const k = typeof c === 'function' ? c() : c, b = k ? k.una : 0; out[i].push([x.sim.now, Math.max(0, b - last[i]) * 8 / every / 1000]); last[i] = b; })); return { points: i => () => smoothed(out[i]), stop: () => t.stop() }; }
const smoothed = p => p.map((q, i) => { const w = p.slice(Math.max(0, i - 4), i + 1); return [q[0], w.reduce((n, v) => n + v[1], 0) / w.length]; });
export { BROADCAST };
