// Writes a capture file that the real Wireshark opens: the classic pcap format
// (24-byte file header, then 16 bytes before every packet; link type 1 = Ethernet).
import { encodeFrame } from './encode.js';

export const CAPTURE_START = Date.UTC(2026, 11, 5, 16, 0, 0); // the clock time of simulated millisecond 0: 5 December 2026, 9 pm in Pakistan

export function writePcap(entries) { // entries: [{ at (ms), frame }]
  const items = entries.map(e => ({ us: Math.round((CAPTURE_START + e.at) * 1000), bytes: encodeFrame(e.frame).bytes }));
  const out = new Uint8Array(24 + items.reduce((n, i) => n + 16 + i.bytes.length, 0)), v = new DataView(out.buffer); let o = 24;
  v.setUint32(0, 0xa1b2c3d4, true); v.setUint16(4, 2, true); v.setUint16(6, 4, true); v.setUint32(16, 65535, true); v.setUint32(20, 1, true);
  for (const i of items) { v.setUint32(o, Math.floor(i.us / 1e6), true); v.setUint32(o + 4, i.us % 1e6, true); v.setUint32(o + 8, i.bytes.length, true); v.setUint32(o + 12, i.bytes.length, true); out.set(i.bytes, o + 16); o += 16 + i.bytes.length; }
  return out;
}

// Listen on a network card, as Wireshark does: every frame that leaves or enters it.
export class Capture {
  constructor(sim, port, { limit = 20000 } = {}) {
    this.port = port; this.list = []; this.limit = limit;
    this.off = [sim.on('send', t => { if (t.from === port) this.add(t.start, t.frame, 'out', t); }), sim.on('arrive', t => { if (t.to === port) this.add(t.arrive, t.frame, 'in', t); })];
  }
  add(at, frame, way, trip) { if (this.list.length >= this.limit) return; const e = { n: this.list.length + 1, at, frame, way, trip }; this.list.push(e); this.onPacket?.(e); }
  clear() { this.list = []; }
  stop() { this.off.forEach(f => f()); }
}
