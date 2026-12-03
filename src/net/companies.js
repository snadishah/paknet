// The internet between companies, for the BGP scenarios: one router stands for one whole company (AS).
// Real: the AS numbers, YouTube's and Facebook's networks, and what happened (docs/REFERENCES.md §1.7, §5.6).
// Simplified: each company really has hundreds of routers, and PTCL has more than one provider.
import { Sim } from './sim.js';
import { Link } from './link.js';
import { Host } from './host.js';
import { Router } from './router.js';
import { resetDeviceCount } from './device.js';
import { dnsServer, dnsResolver, webServer } from './apps.js';
import { distance, MS_PER_KM } from './pakistan.js';
import { prefixOf } from './bgp.js';

const AS = {
  ptcl: { name: 'PTCL', asn: 17557, lat: 24.86, lon: 67.0, lan: '198.18.2.0/24' }, pccw: { name: 'PCCW', asn: 3491, lat: 22.3, lon: 114.2 }, level3: { name: 'Level 3', asn: 3356, lat: 40.7, lon: -74 }, arelion: { name: 'Arelion', asn: 1299, lat: 51.5, lon: -0.1 },
  yt: { name: 'YouTube', asn: 36561, lat: 37.6, lon: -122.4, lan: '208.65.152.0/22' }, fb: { name: 'Facebook', asn: 32934, lat: 37.5, lon: -122.2, lan: '157.240.0.0/16', more: '129.134.30.0/23' },
  eu: { name: 'Internet company in Europe', short: 'Europe', asn: 64601, lat: 50.1, lon: 14.4, lan: '198.18.60.0/24' }, jp: { name: 'Internet company in Japan', short: 'Japan', asn: 64603, lat: 35.7, lon: 139.7, lan: '198.18.63.0/24' }
};
// [provider, customer, rel]: the provider is paid by the customer; peers swap for free
const LINKS = [['pccw', 'ptcl', 'p2c'], ['pccw', 'level3', 'p2p'], ['pccw', 'arelion', 'p2p'], ['level3', 'arelion', 'p2p'], ['arelion', 'eu', 'p2c'], ['pccw', 'jp', 'p2c'], ['level3', 'yt', 'p2c'], ['arelion', 'yt', 'p2c'], ['level3', 'fb', 'p2c'], ['pccw', 'fb', 'p2p']];

export function buildCompanies({ seed = 3, who = 'yt', warmMs = 12000, roas = null, guards = [] } = {}) {
  resetDeviceCount(); const sim = new Sim(seed), dev = {}, links = [], used = Object.keys(AS).filter(id => !['yt', 'fb'].includes(id) || id === who), peers = {}, net = { sim, dev, links, companies: true };
  for (const id of used) { dev[id] = new Router(sim, id, AS[id].name); Object.assign(dev[id], { asn: AS[id].asn, hostname: AS[id].name.replace(/\W/g, '') }); peers[id] = []; }
  LINKS.filter(([a, b]) => used.includes(a) && used.includes(b)).forEach(([a, b, rel], i) => {
    const A = dev[a], B = dev[b], pa = A.addPort(`GigabitEthernet${A.ports.length}/0`, { addr: `10.9.${i + 1}.1`, len: 30 }), pb = B.addPort(`GigabitEthernet${B.ports.length}/0`, { addr: `10.9.${i + 1}.2`, len: 30 }), km = Math.round(distance(AS[a], AS[b]) * 1.3);
    const l = new Link(sim, pa, pb, { name: `${AS[a].name}–${AS[b].name}`, mbps: 50, ms: km * MS_PER_KM, km, kind: 'far' }); l.key = `${a}-${b}`; l.from = a; l.to = b; links.push(l); for (const [p, q] of [[pa, pb], [pb, pa]]) p.device.arp.set(q.ip, { mac: q.mac, at: 0, port: p, still: true });
    peers[a].push({ addr: `10.9.${i + 1}.2`, asn: AS[b].asn, rel: rel === 'p2p' ? 'peer' : 'customer' }); peers[b].push({ addr: `10.9.${i + 1}.1`, asn: AS[a].asn, rel: rel === 'p2p' ? 'peer' : 'provider' });
  });
  const host = (id, at, name, addr, len, o = {}) => { const r = dev[at], gw = addr.replace(/\d+$/, o.gw || '1'); let p = r.ports.find(q => q.lan === gw); if (!p) { p = r.addPort(`GigabitEthernet${r.ports.length}/0`, { addr: gw, len }); p.lan = gw; } const h = dev[id] = new Host(sim, id, name, { addr, len, gw, ...o }); const l = new Link(sim, p, h.card, { mbps: 100, ms: 0.01, kind: 'lan' }); l.key = `${at}-${id}`; links.push(l); return h; };
  host('eu-pc', 'eu', 'PC in Prague', '198.18.60.10', 24); host('jp-pc', 'jp', 'PC in Tokyo', '198.18.63.10', 24); const pk = host('pk-pc', 'ptcl', 'PC in Pakistan', '198.18.2.10', 24, { dns: '198.18.4.53' });
  if (who === 'yt') { const v = host('yt-web', 'yt', 'YouTube server', '208.65.153.238', 22); webServer(v, { '/': { type: 'text/html', text: '<h1>Broadcast yourself</h1>' } }); }
  else { const web = host('fb-web', 'fb', 'Facebook web server', '157.240.1.35', 24), ns = host('fb-dns', 'fb', 'Facebook name server', '129.134.30.12', 24), com = host('com', 'level3', 'Name server of .com', '192.0.2.53', 24), res = host('resolver', 'ptcl', 'DNS resolver', '198.18.4.53', 24); webServer(web, { '/': { type: 'text/html', text: '<h1>facebook</h1>' } }); dnsServer(ns, { ttl: 60, zone: { 'facebook.com': { A: '157.240.1.35' } } }); dnsServer(com, { below: { 'facebook.com': { ns: 'a.ns.facebook.com', addr: '129.134.30.12' } } }); dnsResolver(res, { roots: ['192.0.2.53'] }); pk.dns = res.card.ip; }
  for (const id of used) dev[id].rebuild();
  const own = { ...Object.fromEntries(used.map(id => [id, [AS[id].lan, AS[id].more].filter(Boolean)])), level3: who === 'fb' ? ['192.0.2.0/24'] : [] }; if (who === 'fb') own.ptcl.push('198.18.4.0/24');
  for (const id of used) dev[id].startBgp({ asn: AS[id].asn, peers: peers[id], own: own[id], roas: guards.includes(id) || guards === 'all' ? roas : null });
  net.routers = used.map(id => dev[id]); net.link = k => links.find(l => l.key === k); net.cut = k => net.link(k).set(false); net.repair = k => net.link(k).set(true); net.asOf = n => Object.values(AS).find(a => a.asn === n);
  net.map = { nodes: used.map(id => ({ id, name: AS[id].short || AS[id].name, sub: `AS ${AS[id].asn}`, lat: AS[id].lat, lon: AS[id].lon })), links: links.filter(l => l.kind === 'far').map(l => ({ key: l.key, a: l.from, b: l.to })) };
  net.places = Object.fromEntries(used.map(id => [id, [{ id: 'hall', name: AS[id].name, machines: [id, ...Object.values(dev).filter(d => d.card && d.card.link.other(d.card).device === dev[id]).map(d => d.id)] }]]));
  sim.runFor(warmMs); net.start = sim.now; return net;
}
export const YT_ROAS = [{ ...prefixOf('208.65.152.0/22'), max: 24, asn: 36561 }];
export { AS };
