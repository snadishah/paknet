// TCP, written out: the handshake, numbered bytes, acknowledgements, timers, resending,
// flow control and congestion control (RFC 9293, 5681, 6298, 6582; CUBIC after RFC 9438).
//
// Three things decide how much may be on the way at once:
//   cwnd   what the network seems able to carry (congestion control)
//   rwnd   what the receiver still has room for (flow control)
//   and only what has not been acknowledged yet counts.
import { Stream } from './stream.js';
import { FLAG } from './encode.js';
import { ipStr } from './addr.js';

const MSS = 1460, RTO_MIN = 200, RTO_MAX = 60000, RTO_FIRST = 1000, DELAYED_ACK = 40, MSL = 2000; // MSL is 30–120 s in reality; short here so connections disappear while you watch
const u32 = x => x >>> 0;

export class TcpConnection {
  constructor(host, { laddr, lport, raddr, rport, algo = 'reno', rcvBuf = 65535, readBps = null, delayedAck = true, mss = MSS, maxCwnd = Infinity }) {
    Object.assign(this, { host, sim: host.sim, laddr, lport, raddr, rport, algo, rcvBuf, readBps, delayedAck, mss, maxCwnd });
    this.state = 'CLOSED'; this.out = new Stream(); this.inp = null;
    this.iss = u32(Math.floor(this.sim.random() * 0xffffffff)); this.irs = 0;
    // positions are counted from 0 = the SYN, 1 = the first byte of data (the way Wireshark shows them)
    this.una = 0; this.nxt = 0; this.max = 0; this.rcvNxt = 0;
    this.cwnd = 10 * mss; this.ssthresh = Infinity; this.peerWnd = mss; this.dup = 0; this.recover = 0; this.inRecovery = false;
    this.srtt = null; this.rttvar = 0; this.rto = RTO_FIRST; this.backoff = 1; this.sentAt = new Map(); this.resent = new Set();
    this.ooo = []; this.buffered = 0; this.unacked = 0;
    this.finQueued = false; this.finAt = null; this.peerFin = null;
    this.stats = { sent: 0, resent: 0, timeouts: 0, fast: 0, received: 0 }; this.log = []; this.opened = this.sim.now;
  }
  get key() { return `${this.lport}|${this.raddr}|${this.rport}`; }
  get flight() { return this.nxt - this.una; }
  get established() { return this.state === 'ESTABLISHED' || this.state === 'CLOSE_WAIT'; }
  set(state) { if (state === this.state) return; this.state = state; this.sim.emit('tcp', { conn: this, state }); }
  note(event) { this.log.push({ t: this.sim.now, cwnd: this.cwnd, ssthresh: this.ssthresh, flight: this.flight, rwnd: this.peerWnd, una: this.una, event }); }

  /* ---------- opening ---------- */
  connect() { this.set('SYN_SENT'); this.transmit({ flags: FLAG.SYN, at: 0 }); this.nxt = this.max = 1; this.startTimer(); return this; }
  accept(seg) { this.irs = seg.seq; this.rcvNxt = 1; this.inp = seg.stream; this.peerWnd = seg.wnd; this.mss = Math.min(this.mss, seg.mss || MSS); this.set('SYN_RCVD'); this.transmit({ flags: FLAG.SYN | FLAG.ACK, at: 0 }); this.nxt = this.max = 1; this.startTimer(); }
  open() { this.set('ESTABLISHED'); this.cwnd = 10 * this.mss; if (this.startCwnd) this.cwnd = this.startCwnd * this.mss; this.note('open'); this.onOpen?.(this); this.push(); }

  /* ---------- what the program does ---------- */
  write(piece) { const p = this.out.add(piece); if (this.established) this.push(); return p; }
  close() { if (this.finQueued) return; this.finQueued = true; if (this.established) this.push(); }
  abort() { this.transmit({ flags: FLAG.RST | FLAG.ACK, at: this.nxt }); this.end('reset'); }
  end(why) { this.sim.cancel(this.timer); this.sim.cancel(this.ackTimer); this.sim.cancel(this.probe); this.reader?.stop(); this.set('CLOSED'); this.host.conns.delete(this.key); this.onEnd?.(this, why); }

  /* ---------- sending ---------- */
  window() { return Math.min(this.cwnd, this.peerWnd, this.maxCwnd); }
  push() {
    if (!this.established && this.state !== 'FIN_WAIT_1' && this.state !== 'CLOSING' && this.state !== 'LAST_ACK') return;
    const end = 1 + this.out.length; let sent = false;
    while (this.nxt < end && this.flight < this.window()) {
      const room = this.window() - this.flight, len = Math.min(this.mss, end - this.nxt, Math.max(0, room));
      if (len <= 0 || (len < this.mss && this.nxt + len < end && this.flight > 0)) break; // wait until a full packet fits (no silly little ones)
      this.sendData(this.nxt, len); this.nxt += len; sent = true;
    }
    this.max = Math.max(this.max, this.nxt);
    if (this.finQueued && this.finAt == null && this.nxt >= end) {
      this.finAt = end; this.transmit({ flags: FLAG.FIN | FLAG.ACK, at: end }); this.nxt = end + 1; this.max = Math.max(this.max, this.nxt); sent = true;
      this.set(this.state === 'CLOSE_WAIT' ? 'LAST_ACK' : 'FIN_WAIT_1');
    } else if (this.finAt != null && this.nxt === this.finAt) { this.transmit({ flags: FLAG.FIN | FLAG.ACK, at: this.finAt }); this.nxt++; sent = true; }
    if (sent && !this.timer) this.startTimer();
    if (this.nxt < end && this.peerWnd === 0 && this.flight === 0) this.startProbe();
  }
  sendData(at, len) {
    const again = at < this.max; if (again) { this.stats.resent++; this.resent.add(at + len); this.sentAt.delete(at + len); } else this.sentAt.set(at + len, this.sim.now);
    this.stats.sent++;
    const last = at - 1 + len >= this.out.length || this.out.pieces.some(p => p.start + p.len === at - 1 + len);
    this.transmit({ flags: FLAG.ACK | (last ? FLAG.PSH : 0), at, len, again });
  }
  transmit({ flags, at, len = 0, again = false }) {
    const ack = flags & FLAG.ACK;
    if (ack) { this.unacked = 0; this.sim.cancel(this.ackTimer); this.ackTimer = null; }
    this.host.send(this.raddr, { proto: 'tcp', src: this.laddr, df: true, tcp: {
      sport: this.lport, dport: this.rport, seq: u32(this.iss + at), ack: ack ? u32(this.irs + this.rcvNxt) : 0, relSeq: at, relAck: ack ? this.rcvNxt : 0,
      flags, wnd: Math.max(0, this.rcvBuf - this.buffered), mss: this.mss, stream: this.out, off: at - 1, len, again } });
  }
  ackNow() { if (this.state !== 'CLOSED') this.transmit({ flags: FLAG.ACK, at: this.nxt }); }

  /* ---------- timers ---------- */
  startTimer() { this.sim.cancel(this.timer); this.timer = this.flight > 0 ? this.sim.in(Math.min(RTO_MAX, this.rto * this.backoff), () => this.timeout()) : null; }
  timeout() {
    this.timer = null; this.stats.timeouts++;
    if (this.backoff >= 64) return this.end('timeout');
    this.backoff *= 2;
    if (this.state === 'SYN_SENT') { this.transmit({ flags: FLAG.SYN, at: 0, again: true }); return this.startTimer(); }
    if (this.state === 'SYN_RCVD') { this.transmit({ flags: FLAG.SYN | FLAG.ACK, at: 0, again: true }); return this.startTimer(); }
    // nothing came back for a whole timer: assume the worst, start again from one packet
    this.ssthresh = Math.max(this.flight / 2, 2 * this.mss); this.wMax = this.cwnd; this.epoch = null; this.cwnd = this.mss; this.inRecovery = false; this.dup = 0; this.nxt = this.una; this.sentAt.clear();
    this.note('timeout'); this.sim.emit('tcp', { conn: this, event: 'timeout' });
    this.push(); this.startTimer();
  }
  startProbe() { // the receiver said "no room": ask now and then whether there is room again
    if (this.probe) return;
    const go = () => { this.probe = null; if (this.peerWnd === 0 && this.established) { this.transmit({ flags: FLAG.ACK, at: this.nxt - 1 }); this.probe = this.sim.in(this.rto * 2, go); } };
    this.probe = this.sim.in(this.rto, go);
  }
  measure(to) { // RFC 6298: how long does an answer take? Packets that were sent twice do not count (Karn)
    const at = this.sentAt.get(to); if (at == null || this.resent.has(to)) return;
    const r = this.sim.now - at; this.lastRtt = r;
    if (this.srtt == null) { this.srtt = r; this.rttvar = r / 2; } else { this.rttvar = 0.75 * this.rttvar + 0.25 * Math.abs(this.srtt - r); this.srtt = 0.875 * this.srtt + 0.125 * r; }
    this.rto = Math.max(RTO_MIN, this.srtt + Math.max(1, 4 * this.rttvar));
  }

  /* ---------- receiving ---------- */
  segment(s) {
    if (s.flags & FLAG.RST) return this.state === 'CLOSED' ? null : this.end('reset');
    if (this.state === 'SYN_SENT') {
      if (!(s.flags & FLAG.SYN) || !(s.flags & FLAG.ACK)) return;
      this.irs = s.seq; this.rcvNxt = 1; this.inp = s.stream; this.una = 1; this.peerWnd = s.wnd; this.mss = Math.min(this.mss, s.mss || MSS); this.backoff = 1; this.sim.cancel(this.timer); this.timer = null;
      this.ackNow(); this.measureSyn(); return this.open();
    }
    if (s.flags & FLAG.SYN) { if (this.state === 'SYN_RCVD') this.transmit({ flags: FLAG.SYN | FLAG.ACK, at: 0, again: true }); else this.ackNow(); return; }
    if (s.flags & FLAG.ACK) this.onAck(s);
    if (this.state === 'CLOSED') return;
    if (s.len || s.flags & FLAG.FIN) this.onData(s); else if (s.relSeq < this.rcvNxt && !s.len && s.relSeq === this.rcvNxt - 1 && this.rcvNxt > 1) this.ackNow(); // answer a window probe
  }
  measureSyn() { const r = this.sim.now - this.opened; this.srtt = r; this.rttvar = r / 2; this.rto = Math.max(RTO_MIN, this.srtt + 4 * this.rttvar); }

  onAck(s) {
    const a = s.relAck; if (a > this.max) return;
    const was = this.peerWnd; this.peerWnd = s.wnd; if (s.wnd > 0) { this.sim.cancel(this.probe); this.probe = null; }
    if (this.state === 'SYN_RCVD' && a >= 1) { this.una = 1; this.backoff = 1; this.sim.cancel(this.timer); this.timer = null; this.measureSyn(); this.open(); if (a === 1) return; }
    if (a > this.una) {
      const n = a - this.una; this.measure(a); this.una = a; if (this.nxt < a) this.nxt = a; this.backoff = 1;
      for (const k of this.sentAt.keys()) if (k <= a) this.sentAt.delete(k); for (const k of this.resent) if (k <= a) this.resent.delete(k);
      if (this.inRecovery) {
        if (a >= this.recover) { this.inRecovery = false; this.cwnd = this.ssthresh; this.dup = 0; this.note('recovered'); }
        else { this.sendData(this.una, Math.min(this.mss, 1 + this.out.length - this.una)); this.cwnd = Math.max(this.mss, this.cwnd - n + this.mss); } // one hole filled, another one found (NewReno)
      } else { this.dup = 0; this.grow(n); this.note('ack'); }
      this.sim.cancel(this.timer); this.timer = null; this.startTimer();
      if (this.finAt != null && a > this.finAt) this.finAcked();
      if (this.state === 'CLOSED') return;
      this.onAcked?.(this);
    } else if (a === this.una && this.flight > 0 && !s.len && !(s.flags & FLAG.FIN) && s.wnd === was) {
      this.dup++;
      if (this.inRecovery) { this.cwnd += this.mss; } // one more packet has left the network
      else if (this.dup === 3 && this.una < 1 + this.out.length) this.threeDuplicates();
    }
    this.push();
  }
  threeDuplicates() { // three times the same answer: one packet is missing, the later ones arrived
    this.stats.fast++; this.ssthresh = Math.max(this.flight / 2, 2 * this.mss); this.recover = this.max;
    if (this.algo === 'cubic') { this.wMax = this.cwnd; this.epoch = null; this.ssthresh = Math.max(this.cwnd * 0.7, 2 * this.mss); }
    this.sendData(this.una, Math.min(this.mss, 1 + this.out.length - this.una));
    if (this.algo === 'tahoe') { this.cwnd = this.mss; this.nxt = this.una + this.mss; this.dup = 0; } // Tahoe is careful: back to one packet
    else { this.inRecovery = true; this.cwnd = this.ssthresh + 3 * this.mss; } // Reno: only half as fast
    this.note('fast'); this.sim.emit('tcp', { conn: this, event: 'fast' }); this.startTimer();
  }
  grow(acked) {
    if (this.cwnd < this.ssthresh) { this.cwnd += Math.min(acked, 2 * this.mss); if (this.cwnd > this.ssthresh) this.cwnd = this.ssthresh; } // slow start: doubles every round trip
    else if (this.algo === 'cubic') this.growCubic(acked);
    else this.cwnd += (this.mss * Math.min(acked, 2 * this.mss)) / this.cwnd; // congestion avoidance: one packet more every round trip
  }
  growCubic(acked) {
    const C = 0.4, now = this.sim.now; if (this.epoch == null) { this.epoch = now; this.wMax ??= this.cwnd; this.k = Math.cbrt(Math.max(0, (this.wMax - this.cwnd) / this.mss) / C); this.w0 = this.cwnd; }
    const t = (now - this.epoch + (this.srtt || 0)) / 1000, target = (C * (t - this.k) ** 3) * this.mss + this.wMax, reno = this.w0 + (0.53 * (now - this.epoch) / (this.srtt || 100)) * this.mss;
    const w = Math.max(target, reno); if (w > this.cwnd) this.cwnd += Math.min(acked, ((w - this.cwnd) / this.cwnd) * acked + 1);
  }

  onData(s) {
    const from = s.relSeq, to = s.relSeq + s.len;
    if (s.flags & FLAG.FIN) this.peerFin = to;
    if (s.len && to > this.rcvNxt && this.buffered + (to - this.rcvNxt) <= this.rcvBuf + this.mss) { this.ooo.push([Math.max(from, this.rcvNxt), to]); this.ooo.sort((x, y) => x[0] - y[0]); }
    const before = this.rcvNxt; let gap = false;
    for (const [a, b] of this.ooo) if (a <= this.rcvNxt) this.rcvNxt = Math.max(this.rcvNxt, b); else gap = true;
    this.ooo = this.ooo.filter(([, b]) => b > this.rcvNxt);
    if (this.rcvNxt > before) this.deliver(before, this.rcvNxt);
    let fin = false; if (this.peerFin != null && this.rcvNxt === this.peerFin) { this.rcvNxt++; fin = true; this.peerFin = null; }
    if (this.state === 'CLOSED') return;
    this.unacked++;
    if (fin || gap || from > before || this.rcvNxt === before || !this.delayedAck || this.unacked >= 2) this.ackNow();
    else if (!this.ackTimer) this.ackTimer = this.sim.in(DELAYED_ACK, () => { this.ackTimer = null; this.ackNow(); });
    if (fin) this.peerClosed();
  }
  deliver(a, b) {
    const n = b - a; this.stats.received += n;
    if (this.readBps) { // a slow program: the bytes wait in the buffer and the window shrinks
      this.buffered += n;
      if (!this.reader) this.reader = this.sim.every(50, () => { const take = Math.min(this.buffered, this.readBps / 8 / 20); if (!take) return; const was = this.rcvBuf - this.buffered; this.buffered -= take; if (was < this.mss && this.rcvBuf - this.buffered >= this.mss) this.ackNow(); });
    }
    this.onRead?.({ len: n, text: this.inp.text(a - 1, n), total: b - 1 }, this);
  }
  peerClosed() {
    if (this.state === 'ESTABLISHED') { this.set('CLOSE_WAIT'); this.onPeerClose ? this.onPeerClose(this) : this.close(); }
    else if (this.state === 'FIN_WAIT_1') this.set('CLOSING'); else if (this.state === 'FIN_WAIT_2') this.timeWait();
  }
  finAcked() { if (this.state === 'FIN_WAIT_1') this.set('FIN_WAIT_2'); else if (this.state === 'CLOSING') this.timeWait(); else if (this.state === 'LAST_ACK') this.end('closed'); }
  timeWait() { this.set('TIME_WAIT'); this.sim.cancel(this.timer); this.timer = null; this.sim.in(2 * MSL, () => this.state === 'TIME_WAIT' && this.end('closed')); }
  toString() { return `${ipStr(this.laddr)}:${this.lport} to ${ipStr(this.raddr)}:${this.rport}`; }
}
