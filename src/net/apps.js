// The programs that run on the computers (chapter 2 of the book).
import { ip, ipStr, BROADCAST, netOf } from './addr.js';

/* ---------- DNS: from a name to an address ---------- */
const DNS_PORT = 53, root = n => (n.includes('.') ? n.slice(n.indexOf('.') + 1) : '');

// A name server that owns a zone. zone: { 'lahore.example': { A: '198.18.2.80' }, … };
// below: { 'example': { ns: 'ns.example', addr: '…' } } are the zones it only points to.
export function dnsServer(host, { zone = {}, below = {}, ttl = 300 }) {
  const find = name => { let n = name; while (n) { if (below[n]) return n; n = root(n); } return below[name] ? name : null; };
  host.dnsZone = zone;
  host.bind(DNS_PORT, p => {
    const q = p.udp.dns; if (!q || q.qr) return; let r = { id: q.id, qr: true, rd: q.rd, name: q.name, type: q.type, answers: [], authority: [], additional: [], aa: false, rcode: 0 };
    const rec = zone[q.name], cut = find(q.name);
    if (rec && rec[q.type]) { const v = [].concat(rec[q.type]); r = { ...r, aa: true, answers: v.map(a => (q.type === 'A' ? { name: q.name, type: 'A', ttl: rec.ttl ?? ttl, addr: ip(a), data: a } : { name: q.name, type: q.type, ttl, data: a })) }; if (q.type === 'MX' && zone[v[0]]?.A) r.additional = [{ name: v[0], type: 'A', ttl, addr: ip(zone[v[0]].A), data: zone[v[0]].A }]; }
    else if (cut) { const d = below[cut]; r = { ...r, authority: [{ name: cut, type: 'NS', ttl: 3600, data: d.ns }], additional: [{ name: d.ns, type: 'A', ttl: 3600, addr: ip(d.addr), data: d.addr }] }; }
    else r = { ...r, aa: true, rcode: 3 };
    host.sendUdp(p.src, DNS_PORT, p.udp.sport, { dns: r });
  });
}

// The resolver of the internet company: it asks the root, then .example, then the owner, and remembers the answer.
export function dnsResolver(host, { roots }) {
  const cache = host.dnsCache = new Map(), jobs = new Map();
  const reply = (to, q, r) => host.sendUdp(to.src, DNS_PORT, to.udp.sport, { dns: { id: q.id, qr: true, rd: true, ra: true, aa: false, name: q.name, type: q.type, answers: r.answers || [], authority: [], additional: r.additional || [], rcode: r.rcode || 0 } });
  const finish = (job, r) => { jobs.delete(job.port); host.udp.delete(job.port); host.sim.cancel(job.timer); for (const { p, q } of job.askers) reply(p, q, r); };
  const ask = (job, server) => {
    job.server = server; host.sim.cancel(job.timer); job.timer = host.sim.in(2000, () => { if (++job.tries >= 2) finish(job, { rcode: 2 }); else ask(job, server); });
    host.sendUdp(server, job.port, DNS_PORT, { dns: { id: job.id, qr: false, rd: false, name: job.name, type: job.type, answers: [], authority: [], additional: [] } });
  };
  host.bind(DNS_PORT, p => {
    const q = p.udp.dns; if (!q || q.qr) return;
    const hit = cache.get(q.type + q.name); if (hit && hit.until > host.sim.now) return reply(p, q, { answers: hit.answers.map(a => ({ ...a, ttl: Math.ceil((hit.until - host.sim.now) / 1000) })), additional: hit.additional });
    const same = [...jobs.values()].find(j => j.name === q.name && j.type === q.type); if (same) return same.askers.push({ p, q });
    const job = { name: q.name, type: q.type, port: host.port16(), id: host.sim.int(1, 65535), askers: [{ p, q }], tries: 0 }; jobs.set(job.port, job);
    host.bind(job.port, a => {
      const r = a.udp.dns; if (!r?.qr || r.id !== job.id || r.name !== job.name) return host.sim.emit('drop', { packet: a, device: host, why: 'an answer nobody asked for' }); // this number is all that protects DNS (see the fake answer scenario)
      if (r.answers.length) { cache.set(job.type + job.name, { answers: r.answers, additional: r.additional, until: host.sim.now + r.answers[0].ttl * 1000 }); host.sim.emit('table', { device: host, what: 'dns', text: `remembers ${job.name} = ${r.answers[0].data}` }); return finish(job, r); }
      if (r.rcode) return finish(job, r);
      const next = r.additional.find(x => x.type === 'A'); if (next) { job.tries = 0; ask(job, next.addr); } else finish(job, { rcode: 2 });
    });
    ask(job, ip(roots[0]));
  });
}

// What a computer does: ask its resolver (and remember for a while)
export function lookup(host, name, done, type = 'A') {
  if (ip(name) != null && /^\d/.test(name)) return done(ip(name));
  host.names ||= new Map(); const hit = host.names.get(type + name); if (hit && hit.until > host.sim.now) return done(hit.addr, { cached: true });
  const port = host.port16(), id = host.sim.int(1, 65535); let tries = 0, timer; const at = host.sim.now;
  const ask = () => { if (++tries > 3) { host.udp.delete(port); return done(null, { error: 'no answer from the DNS server' }); } host.sendUdp(host.dns, port, DNS_PORT, { dns: { id, qr: false, rd: true, name, type, answers: [], authority: [], additional: [] } }); timer = host.sim.in(5000, ask); };
  host.bind(port, p => {
    const r = p.udp.dns; if (!r?.qr || r.id !== id) return; host.udp.delete(port); host.sim.cancel(timer);
    const a = type === 'MX' ? r.additional[0] : r.answers[0]; if (!a) return done(null, { error: r.rcode === 3 ? 'there is no such name' : 'the DNS servers did not answer' });
    host.names.set(type + name, { addr: a.addr, until: host.sim.now + a.ttl * 1000 }); done(a.addr, { ms: host.sim.now - at });
  });
  ask();
}

/* ---------- the web ---------- */
// pages: { '/': { type, text } or { type, len } }
export function webServer(host, pages, { port = 80, tcp = {}, thinkMs = 1, name = 'PakNet-Server' } = {}) {
  host.pages = pages; host.served = 0;
  host.listen(port, conn => {
    let got = '';
    conn.onRead = ({ text }) => {
      got += text; let i;
      while ((i = got.indexOf('\r\n\r\n')) >= 0) {
        const head = got.slice(0, i); got = got.slice(i + 4); const [line] = head.split('\r\n'), [, path] = line.split(' '), page = host.pages[path], keep = !/connection: close/i.test(head);
        host.sim.in(thinkMs, () => {
          if (!conn.established) return; host.served++;
          const body = page || { type: 'text/html', text: '<h1>404 Not Found</h1>' }, len = body.bytes ? body.bytes.length : body.text != null ? new TextEncoder().encode(body.text).length : body.len;
          const h = `HTTP/1.1 ${page ? '200 OK' : '404 Not Found'}\r\nServer: ${name}\r\nContent-Type: ${body.type}\r\nContent-Length: ${len}\r\nConnection: ${keep ? 'keep-alive' : 'close'}\r\n\r\n`;
          conn.out.add({ text: h, label: `HTTP/1.1 ${page ? '200 OK' : '404 Not Found'} (${body.type})`, proto: 'HTTP' });
          conn.write(body.bytes ? { bytes: body.bytes, proto: 'HTTP' } : body.text != null ? { text: body.text, proto: 'HTTP' } : { len, proto: 'HTTP' }); if (!keep) conn.close();
        });
      }
    };
  }, tcp);
}

// Read one or more things over one connection. onPage(path, info) for each, then onDone().
export function webGet(host, addr, hostName, paths, { port = 80, keep = true, tcp = {}, headers = '', onOpen, onHead, onProgress, onPage, onDone, onFail } = {}) {
  const list = [...paths], at = host.sim.now; let head = '', want = null, got = 0, cur = null, body = '';
  const ask = c => { cur = list.shift(); if (cur == null) { c.close(); return onDone?.({ ms: host.sim.now - at, conn: c }); } head = ''; want = null; got = 0; body = ''; const last = !keep; c.write({ text: `GET ${cur} HTTP/1.1\r\nHost: ${hostName}\r\nUser-Agent: PakNet\r\n${headers}${last ? 'Connection: close\r\n' : ''}\r\n`, label: `GET ${cur} HTTP/1.1`, proto: 'HTTP' }); };
  const conn = host.connect(addr, port, { ...tcp, onOpen: c => { onOpen?.(c); ask(c); }, onEnd: (c, why) => { if (why !== 'closed' && cur != null) onFail?.(why); },
    onRead: (d, c) => {
      let len = d.len;
      if (want == null) { head += d.text; const i = head.indexOf('\r\n\r\n'); if (i < 0) return; want = +(/content-length: (\d+)/i.exec(head)?.[1] || 0); onHead?.(cur, head.slice(0, i)); len = d.len - (i + 4 - (head.length - d.text.length)); body = head.slice(i + 4); } else body += d.text;
      got += len; onProgress?.(got, want, c);
      if (got >= want) { const p = cur; cur = null; onPage?.(p, { status: head.split('\r\n')[0], bytes: want, ms: host.sim.now - at, body }); if (keep && list.length) ask(c); else if (list.length || keep) { cur = null; c.close(); onDone?.({ ms: host.sim.now - at, conn: c, left: list }); } else { c.close(); onDone?.({ ms: host.sim.now - at, conn: c }); } }
    } });
  return conn;
}

/* ---------- email (SMTP, RFC 5321): a conversation in plain words ---------- */
export function mailServer(host, name) {
  host.inbox = [];
  host.listen(25, conn => {
    let got = '', data = false, msg = []; const say = (text, label = text.trim()) => conn.write({ text, label, proto: 'SMTP' });
    conn.onOpen = () => say(`220 ${name} ready\r\n`);
    conn.onRead = ({ text }) => {
      got += text; let i;
      while ((i = got.indexOf('\r\n')) >= 0) {
        const line = got.slice(0, i); got = got.slice(i + 2);
        if (data) { if (line === '.') { data = false; host.inbox.push(msg.join('\n')); msg = []; say('250 Message accepted\r\n'); } else msg.push(line); continue; }
        if (/^HELO/i.test(line)) say(`250 Hello, I am ${name}\r\n`); else if (/^MAIL/i.test(line)) say('250 Sender ok\r\n'); else if (/^RCPT/i.test(line)) say('250 Receiver ok\r\n');
        else if (/^DATA/i.test(line)) { data = true; say('354 Go ahead, end with a dot\r\n'); } else if (/^QUIT/i.test(line)) { say('221 Goodbye\r\n'); conn.close(); }
      }
    };
  });
}
export function sendMail(host, addr, { helo, from, to, subject, text, onLine, onDone }) {
  const steps = [`HELO ${helo}\r\n`, `MAIL FROM:<${from}>\r\n`, `RCPT TO:<${to}>\r\n`, 'DATA\r\n', `From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\n\r\n${text}\r\n.\r\n`, 'QUIT\r\n']; let i = 0;
  return host.connect(addr, 25, { onRead: ({ text: t }, c) => { onLine?.('S', t.trim()); if (i < steps.length) { const s = steps[i++]; onLine?.('C', s.trim()); c.write({ text: s, label: s.split('\r\n')[0], proto: 'SMTP' }); } }, onEnd: () => onDone?.() });
}

/* ---------- a voice call over UDP: a small packet every 20 ms, never sent again ---------- */
export function voiceCall(host, peer, { seconds = 3, port = 5004, onDone } = {}) {
  const n = Math.round(seconds * 50), got = [], ssrc = host.sim.int(1, 0x7fffffff); let i = 0;
  peer.bind(port, p => { if (p.udp.rtp) got.push({ seq: p.udp.rtp.seq, ms: host.sim.now - p.born }); });
  const t = host.sim.every(20, () => { host.sendUdp(peer.card.ip, port, port, { rtp: { seq: ++i, ts: i * 160, ssrc, len: 160 } }); if (i >= n) { t.stop(); host.sim.in(1500, () => { peer.udp.delete(port); onDone?.({ sent: n, got: got.length, late: got.filter(g => g.ms > 150).length, delays: got.map(g => g.ms) }); }); } });
  return { got, stop: () => t.stop() };
}

/* ---------- DHCP: how a new computer gets its address (RFC 2131) ---------- */
export function dhcpClient(host, onDone) {
  const xid = host.sim.int(1, 0x7fffffff); let step = 0, timer, tries = 0;
  const body = (type, extra = {}) => ({ sport: 68, dport: 67, dhcp: { type, xid, chaddr: host.card.mac, ...extra } });
  const discover = () => { if (tries++ > 3) return onDone?.(null); step = 1; host.send(BROADCAST, { proto: 'udp', src: 0, udp: body(1) }); timer = host.sim.in(3000, discover); };
  host.setIp(host.card, null, 24); host.gw = host.dns = null;
  host.bind(68, p => {
    const d = p.udp.dhcp; if (!d || d.xid !== xid) return;
    if (d.type === 2 && step === 1) { step = 2; host.sim.cancel(timer); host.send(BROADCAST, { proto: 'udp', src: 0, udp: body(3, { req: d.yiaddr, server: d.server }) }); }
    else if (d.type === 5 && step === 2) { step = 3; host.udp.delete(68); host.setIp(host.card, d.yiaddr, d.masklen); host.gw = d.gw; host.dns = d.dns; host.sim.emit('table', { device: host, what: 'ip', text: `got the address ${ipStr(d.yiaddr)}` }); onDone?.(d); }
  });
  discover();
}

/* ---------- three ways to send reliably (chapter 3.4), each over plain UDP so you can compare them ---------- */
// mode: 'wait' (one packet at a time), 'gbn' (Go-Back-N), 'sr' (Selective Repeat)
export function reliableSend(host, peer, { mode, packets = 30, window = 8, len = 1000, timeout = 250, port = 7000, onEvent, onDone }) {
  const N = mode === 'wait' ? 1 : window, acked = new Set(), got = new Set(), timers = new Map(), at = host.sim.now, st = { sent: 0, again: 0 }; let base = 0, next = 0, expected = 0, finished = false;
  const tell = (what, seq) => onEvent?.({ what, seq, base, next, t: host.sim.now - at });
  const tx = (seq, again) => { st.sent++; if (again) st.again++; host.sendUdp(peer.card.ip, port, port, { len, text: `packet ${seq}`, note: `Packet number ${seq}${again ? ', sent again' : ''}`, seq }); tell(again ? 'again' : 'send', seq); };
  const arm = seq => { host.sim.cancel(timers.get(seq)); timers.set(seq, host.sim.in(timeout, () => expire(seq))); };
  const expire = seq => { if (finished) return; if (mode === 'sr') { if (!acked.has(seq)) { tx(seq, true); arm(seq); } } else { for (let s = base; s < next; s++) tx(s, true); arm(base); } };
  const fill = () => { while (next < packets && next < base + N) { tx(next, false); if (mode === 'sr' || next === base) arm(mode === 'sr' ? next : base); next++; } };
  peer.bind(port, p => {
    const s = p.udp.seq; if (s == null) return; let a;
    if (mode === 'sr') { got.add(s); a = s; tell('got', s); } else if (s === expected) { got.add(s); expected++; a = s; tell('got', s); } else { a = expected - 1; tell(s < expected ? 'twice' : 'thrown', s); }
    if (a >= 0) peer.sendUdp(p.src, port, port, { len: 8, text: `ack ${a}`, note: `I have packet ${a}`, ack: a });
  });
  host.bind(port, p => {
    const a = p.udp.ack; if (a == null || finished) return; tell('ack', a);
    if (mode === 'sr') { acked.add(a); host.sim.cancel(timers.get(a)); while (acked.has(base)) base++; } else if (a >= base) { for (let s = base; s <= a; s++) host.sim.cancel(timers.get(s)); base = a + 1; if (base < next) arm(base); }
    if (base >= packets) { finished = true; for (const t of timers.values()) host.sim.cancel(t); host.udp.delete(port); peer.udp.delete(port); return onDone?.({ ...st, ms: host.sim.now - at }); }
    fill();
  });
  fill(); return st;
}
export { netOf };
