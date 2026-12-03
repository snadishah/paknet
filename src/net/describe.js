// One line about a frame: the protocol, Wireshark's "Info" text, and the same thing in plain words.
import { ipStr } from './addr.js';
import { FLAG, flagText, icmpText, DHCP_TYPE, RCODE, ospfText } from './encode.js';

// Wireshark's own default colours (View → Coloring Rules), so the list here looks like the list there
export const COLORS = { TCP: '#e7e6ff', HTTP: '#e4ffc7', SMTP: '#e7e6ff', BGP: '#fff3d6', UDP: '#daeeff', DNS: '#daeeff', DHCP: '#daeeff', RTP: '#daeeff', ICMP: '#fce0ff', ARP: '#faf0d7', OSPF: '#fff3d6', RIP: '#fff3d6', BAD: '#12272e', SYN: '#a0a0a0' };
// the same families, strong enough to be seen on the map
export const DOTS = { TCP: '#6d63e8', HTTP: '#4fa31a', SMTP: '#6d63e8', BGP: '#c98a12', UDP: '#2389da', DNS: '#2389da', DHCP: '#2389da', RTP: '#2389da', ICMP: '#d23bd6', ARP: '#b08a3e', OSPF: '#c98a12', RIP: '#c98a12' };

export function describe(f) {
  if (f.arp) { const a = f.arp; return a.op === 1 ? { proto: 'ARP', src: f.src, dst: 'Broadcast', info: `Who has ${ipStr(a.tpa)}? Tell ${ipStr(a.spa)}`, easy: `Everyone: who has ${ipStr(a.tpa)}?` } : { proto: 'ARP', src: f.src, dst: f.dst, info: `${ipStr(a.spa)} is at ${a.sha}`, easy: `I do. My MAC address is ${a.sha}` }; }
  const p = f.ip, out = { src: ipStr(p.src), dst: ipStr(p.dst) };
  if (p.frag && (p.frag.off > 0 || p.frag.more)) return { ...out, proto: 'IPv4', color: p.proto.toUpperCase(), info: `Fragmented IP protocol (proto=${p.proto.toUpperCase()}, off=${p.frag.off}, ID=${(p.id & 0xffff).toString(16).padStart(4, '0')})`, easy: `A piece of a bigger packet, from byte ${p.frag.off}` };
  if (p.proto === 'icmp') { const i = p.icmp; return i.type === 8 || i.type === 0 ? { ...out, proto: 'ICMP', info: `Echo (ping) ${i.type ? 'request' : 'reply'}  id=0x${i.id.toString(16).padStart(4, '0')}, seq=${i.seq}, ttl=${p.ttl}`, easy: i.type ? 'Are you there?' : "Yes, I'm here" } : { ...out, proto: 'ICMP', info: icmpText(i), easy: `Sorry: ${icmpText(i).toLowerCase()}` }; }
  if (p.proto === 'ospf') return { ...out, proto: 'OSPF', info: { 1: 'Hello Packet', 4: 'LS Update', 5: 'LS Acknowledge' }[p.ospf.type], easy: ospfText(p.ospf) };
  if (p.proto === 'udp') {
    const u = p.udp;
    if (u.dns) { const d = u.dns, id = '0x' + d.id.toString(16).padStart(4, '0'); return { ...out, proto: 'DNS', info: d.qr ? `Standard query response ${id} ${d.rcode ? RCODE[d.rcode] + ' ' : ''}${d.type} ${d.name}${d.answers.map(a => ` ${a.type} ${a.data}`).join('')}${!d.answers.length && d.authority.length ? ` NS ${d.authority[0].data}` : ''}` : `Standard query ${id} ${d.type} ${d.name}`, easy: d.qr ? (d.answers.length ? `${d.name} is ${d.answers[0].data}` : d.rcode ? `No: ${RCODE[d.rcode]}` : `I don't know, ask ${d.authority[0]?.data}`) : `What is the address of ${d.name}?` }; }
    if (u.dhcp) return { ...out, proto: 'DHCP', info: `DHCP ${DHCP_TYPE[u.dhcp.type]} - Transaction ID 0x${u.dhcp.xid.toString(16)}`, easy: { 1: 'Can anyone give me an address?', 2: `You can have ${ipStr(u.dhcp.yiaddr || 0)}`, 3: `Yes, I'll take ${ipStr(u.dhcp.req || 0)}`, 5: "Done, it's yours" }[u.dhcp.type] };
    if (u.rip) return { ...out, proto: 'RIP', info: u.rip.command === 1 ? 'Request' : 'Response', easy: u.rip.command === 1 ? 'Send me your table, please' : 'Here is my table' };
    if (u.rtp) return { ...out, proto: 'RTP', info: `PT=ITU-T G.711 PCMU, Seq=${u.rtp.seq}`, easy: `20 ms of voice, part ${u.rtp.seq}` };
    return { ...out, proto: 'UDP', info: `${u.sport} → ${u.dport} Len=${u.len || 0}`, easy: u.note || `${u.len} bytes` };
  }
  const t = p.tcp, piece = t.len ? t.stream.startsIn(t.off, t.len) : null, flags = flagText(t.flags);
  const tcp = `${t.sport} → ${t.dport} [${flags}] Seq=${t.relSeq}${t.flags & FLAG.ACK ? ` Ack=${t.relAck}` : ''} Win=${Math.min(65535, t.wnd)} Len=${t.len}${t.flags & FLAG.SYN ? ` MSS=${t.mss}` : ''}`;
  const easy = t.flags & FLAG.SYN ? (t.flags & FLAG.ACK ? 'Yes! Can you hear me too?' : 'Hello, can we talk?') : t.flags & FLAG.RST ? 'No, closed' : t.flags & FLAG.FIN ? "I'm done. Goodbye" : t.len ? (piece ? piece.easy || piece.label : `Bytes ${t.relSeq} to ${t.relSeq + t.len - 1}`) : `Got everything up to byte ${t.relAck - 1}`;
  return { ...out, proto: piece?.proto || 'TCP', info: piece ? piece.label : (t.again ? '[TCP Retransmission] ' : '') + tcp, easy: (t.again ? 'Again: ' : '') + easy, bad: !!t.again, syn: !!(t.flags & (FLAG.SYN | FLAG.FIN)), tcp };
}

// the name of the packet, as short as possible: what students call it
export function tagOf(f) {
  if (f.arp) return f.arp.op === 1 ? 'ARP request' : 'ARP reply';
  const p = f.ip; if (p.frag && (p.frag.off > 0 || p.frag.more)) return 'Fragment';
  if (p.proto === 'icmp') return p.icmp.type === 8 ? 'Ping' : p.icmp.type === 0 ? 'Reply' : 'ICMP';
  if (p.proto === 'ospf') return { 1: 'Hello', 4: 'LS Update', 5: 'LS Ack' }[p.ospf.type];
  if (p.proto === 'udp') { const u = p.udp; return u.dns ? (u.dns.qr ? 'DNS answer' : 'DNS query') : u.dhcp ? 'DHCP ' + { 1: 'Discover', 2: 'Offer', 3: 'Request', 5: 'ACK' }[u.dhcp.type] : u.rip ? 'RIP' : u.rtp ? 'Voice' : u.ack != null ? 'ACK ' + u.ack : u.seq != null ? 'Packet ' + u.seq : 'UDP'; }
  const t = p.tcp, F = FLAG; if (t.flags & F.SYN) return t.flags & F.ACK ? 'SYN ACK' : 'SYN'; if (t.flags & F.RST) return 'RST'; if (t.flags & F.FIN) return 'FIN';
  if (!t.len) return 'ACK'; const piece = t.stream.startsIn(t.off, t.len); return piece?.proto || (t.again ? 'Again' : 'Data');
}
