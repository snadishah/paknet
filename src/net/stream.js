// The bytes an application hands to TCP, kept as pieces: text (a request, a page) or filler
// (the inside of a video), so a 5 MB download does not need 5 MB of memory.

export const FILLER = 0x70; // 'p'
const enc = new TextEncoder(), dec = new TextDecoder('latin1');

export class Stream {
  constructor() { this.pieces = []; this.length = 0; }

  // piece: { text } or { len }, with an optional label such as 'GET /index.html HTTP/1.1'
  add({ text = null, len = 0, label = null, easy = null, proto = null, bytes = null, msg = null }) {
    const data = bytes || (text != null ? enc.encode(text) : null);
    const piece = { start: this.length, len: data ? data.length : len, data, label, easy, proto, msg, isText: text != null };
    this.pieces.push(piece); this.length += piece.len;
    return piece;
  }

  // the real bytes from off, n of them
  bytes(off, n) {
    const out = new Uint8Array(n).fill(FILLER);
    for (const p of this.pieces) {
      if (!p.data || p.start + p.len <= off || p.start >= off + n) continue;
      const from = Math.max(off, p.start), to = Math.min(off + n, p.start + p.len);
      out.set(p.data.subarray(from - p.start, to - p.start), from - off);
    }
    return out;
  }

  // the text in that range (filler is skipped), for the application that reads it
  text(off, n) {
    let s = '';
    for (const p of this.pieces) {
      if (!p.isText || p.start + p.len <= off || p.start >= off + n) continue;
      s += dec.decode(p.data.subarray(Math.max(off, p.start) - p.start, Math.min(off + n, p.start + p.len) - p.start));
    }
    return s;
  }

  // the piece that begins inside this range, if any: used to name the packet ('GET /…')
  startsIn(off, n) { return this.pieces.find(p => p.label && p.start >= off && p.start < off + n) || null; }
  protoAt(off) { const p = this.pieces.find(q => off >= q.start && off < q.start + q.len); return p?.proto || null; }
}
