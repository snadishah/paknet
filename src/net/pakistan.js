// The network PAKNET simulates: 12 Pakistani cities, the internet company's own routers in Marseille,
// Singapore and Kashgar, a village that only has a satellite dish, and the computers behind them.
//
// Real: where the cities are, which sea cables land in Karachi and how long they are (docs/REFERENCES.md §9.4),
//       the satellite's place (38.2° East) and so every delay.
// Made up for teaching: which roads the fibre follows, all addresses (reserved test ranges), and the speeds,
//       which are about 1,000 times smaller than in reality so that you can see single packets.
import { Sim } from './sim.js';
import { Link } from './link.js';
import { Switch, Hub, resetDeviceCount } from './device.js';
import { Host } from './host.js';
import { Router } from './router.js';
import { dnsServer, dnsResolver, webServer, mailServer } from './apps.js';
import { ip } from './addr.js';
import { PICTURE } from './picture.js';

export const MS_PER_KM = 0.005;       // light in glass: about 200,000 km a second
export const ROAD_FACTOR = 1.5;       // fibre is longer than the straight line (docs/REFERENCES.md §7)

export const CITIES = {
  khi: { name: 'Karachi', lat: 24.86, lon: 67.01, net: 1 }, hyd: { name: 'Hyderabad', lat: 25.39, lon: 68.37, net: 10 },
  suk: { name: 'Sukkur', lat: 27.70, lon: 68.86, net: 9 }, mul: { name: 'Multan', lat: 30.20, lon: 71.47, net: 7 },
  fsd: { name: 'Faisalabad', lat: 31.42, lon: 73.08, net: 8 }, lhe: { name: 'Lahore', lat: 31.52, lon: 74.35, net: 2 },
  isb: { name: 'Islamabad', lat: 33.68, lon: 73.05, net: 3 }, pew: { name: 'Peshawar', lat: 34.01, lon: 71.58, net: 4 },
  uet: { name: 'Quetta', lat: 30.18, lon: 66.99, net: 5 }, gwd: { name: 'Gwadar', lat: 25.12, lon: 62.33, net: 6 },
  gil: { name: 'Gilgit', lat: 35.92, lon: 74.31, net: 11 }, khr: { name: 'Kharan', lat: 28.58, lon: 65.42, net: 20, satellite: true },
  mrs: { name: 'Marseille', lat: 43.29, lon: 5.37, abroad: true }, sin: { name: 'Singapore', lat: 1.34, lon: 103.65, abroad: true }, ksg: { name: 'Kashgar', lat: 39.47, lon: 75.99, abroad: true },
  muz: { name: 'Muzaffarabad', lat: 34.37, lon: 73.47, net: 12 } // new cities and links go at the end: their place in the list is their address
};

// [from, to, name, km of cable or null (road), Mbit/s, kind]
export const LINKS = [
  ['khi', 'hyd', null, null, 20, 'fibre'], ['hyd', 'suk', null, null, 20, 'fibre'], ['suk', 'mul', null, null, 20, 'fibre'], ['mul', 'fsd', null, null, 20, 'fibre'], ['mul', 'lhe', null, null, 20, 'fibre'],
  ['fsd', 'lhe', null, null, 20, 'fibre'], ['fsd', 'isb', null, null, 20, 'fibre'], ['lhe', 'isb', null, null, 20, 'fibre'], ['isb', 'pew', null, null, 20, 'fibre'],
  ['khi', 'uet', null, null, 10, 'fibre'], ['suk', 'uet', null, null, 10, 'fibre'], ['uet', 'pew', null, null, 10, 'fibre'], ['khi', 'gwd', null, null, 10, 'fibre'], ['gwd', 'uet', null, null, 10, 'fibre'],
  ['isb', 'gil', null, null, 10, 'fibre'], ['gil', 'ksg', 'Pak-China fibre', 820, 4, 'fibre'],
  ['khi', 'mrs', 'AAE-1', 8722, 20, 'sea'], ['khi', 'mrs', 'IMEWE', 8743, 12, 'sea'], ['khi', 'mrs', 'SEA-ME-WE 4', 8793, 12, 'sea'], ['khi', 'sin', 'SEA-ME-WE 5', 6294, 20, 'sea'],
  ['ksg', 'sin', 'through China', 7000, 10, 'far'], ['sin', 'mrs', 'round by America', 27000, 20, 'far'],
  ['khi', 'khr', 'PakSat-MM1', 74701, 2, 'satellite'],
  ['isb', 'muz', null, null, 10, 'fibre']
];

export const distance = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

const PAGE = `<html>\r\n<head><title>Lahore</title><link href="/style.css"></head>\r\n<body>\r\n<h1>Salam from Lahore</h1>\r\n<img src="/minar.jpg">\r\n<p>${'Minar-e-Pakistan is 70 metres high. '.repeat(10)}</p>\r\n</body>\r\n</html>\r\n`;

export function buildPakistan({ seed = 7, routing = 'ospf', rip = {}, warmMs = null, officeHub = false } = {}) {
  resetDeviceCount();
  const sim = new Sim(seed), dev = {}, links = [], net = { sim, dev, links, routing };

  /* routers, one in every city */
  for (const [id, c] of Object.entries(CITIES)) dev[id] = new Router(sim, id, c.name);
  const routerId = id => ip(`1.1.1.${Object.keys(CITIES).indexOf(id) + 1}`);

  /* the long links */
  LINKS.forEach(([a, b, name, cableKm, mbps, kind], i) => {
    const A = dev[a], B = dev[b], km = Math.round(cableKm ?? distance(CITIES[a], CITIES[b]) * ROAD_FACTOR), n = i + 1;
    const cost = kind === 'satellite' ? 5000 : Math.max(1, Math.round(km / 10));
    const pa = A.addPort(`GigabitEthernet${A.ports.length}/0`, { addr: `10.0.${n}.1`, len: 30, cost }), pb = B.addPort(`GigabitEthernet${B.ports.length}/0`, { addr: `10.0.${n}.2`, len: 30, cost });
    const ms = kind === 'satellite' ? km / 299.792 : km * MS_PER_KM; // radio travels faster than light in glass
    const link = new Link(sim, pa, pb, { name: name || `${CITIES[a].name}–${CITIES[b].name}`, mbps, ms, km, kind, queue: 64 }); Object.assign(link, { key: name ? name.toLowerCase().replace(/[^a-z0-9]/g, '') : `${a}-${b}`, from: a, to: b }); links.push(link);
    for (const [p, q] of [[pa, pb], [pb, pa]]) p.device.arp.set(q.ip, { mac: q.mac, at: 0, port: p, still: true }); // routers that have been neighbours for years know each other
  });

  /* a switch and some computers in every city */
  const lan = (router, id, name, net24, len = 24, mbps = 100) => {
    const sw = dev[id] = new Switch(sim, id, name), p = router.addPort(`GigabitEthernet${router.ports.length}/0`, { addr: `${net24}.1`, len, cost: 1 });
    join(sw, p, mbps); sw.gateway = p; return sw;
  };
  const join = (sw, port, mbps = 100, ms = 0.005) => { const l = new Link(sim, port, sw.addPort(`Fa0/${sw.ports.length + 1}`), { mbps, ms, kind: 'lan', queue: 128 }); l.key = `${port.device.id}-${sw.id}`; links.push(l); return l; };
  const host = (sw, id, name, addr, opts = {}) => { const g = sw.gateway, h = dev[id] = new Host(sim, id, name, { addr, gw: g.ip, dns: '198.18.1.53', ...opts }); join(sw, h.card, opts.mbps); return h; };
  for (const [id, c] of Object.entries(CITIES)) if (!c.abroad) lan(dev[id], `${id}-sw`, `${c.name} switch`, `198.18.${c.net}`);
  lan(dev.mrs, 'mrs-sw', 'Marseille switch', '203.0.113'); lan(dev.sin, 'sin-sw', 'Singapore switch', '198.51.100');

  // Karachi: the internet company's own servers, and an office that shares one address
  const resolver = host(dev['khi-sw'], 'resolver', 'DNS resolver', '198.18.1.53', { kind: 'server' });
  host(dev['khi-sw'], 'cdn', 'Nearby copy server', '198.18.1.80', { kind: 'server' });
  const office = dev.office = new Router(sim, 'office', 'Office router', { kind: 'office' });
  const out = office.addPort('GigabitEthernet0/0', { addr: '198.18.1.2', len: 24 }), inn = office.addPort('GigabitEthernet1/0', { addr: '192.168.1.1', len: 24 }); out.outside = true; inn.inside = true;
  join(dev['khi-sw'], out, 10, 0.05); office.useNat(); office.route('0.0.0.0/0', '198.18.1.1'); office.useDhcp(inn, { from: '192.168.1.100', to: '192.168.1.150', dns: '198.18.1.53' });
  const osw = dev['office-sw'] = officeHub ? new Hub(sim, 'office-sw', 'Office hub') : new Switch(sim, 'office-sw', 'Office switch'); osw.gateway = inn; join(osw, inn);
  host(osw, 'pc1', 'Office PC', '192.168.1.10'); host(osw, 'pc2', 'Reception PC', '192.168.1.11'); host(osw, 'laptop', 'New laptop', null, { gw: null, dns: null, kind: 'laptop' });

  // Lahore: a web server and the name server that owns lahore.example
  const web = host(dev['lhe-sw'], 'web', 'Web server', '198.18.2.80', { kind: 'server' }), dnsL = host(dev['lhe-sw'], 'dns-lhe', 'Name server of lahore.example', '198.18.2.53', { kind: 'server' }); host(dev['lhe-sw'], 'lhe-pc', 'Lahore PC', '198.18.2.10');
  // Islamabad: a university
  const dnsU = host(dev['isb-sw'], 'dns-isb', 'Name server of uni.example', '198.18.3.53', { kind: 'server' }), mail = host(dev['isb-sw'], 'mail', 'Mail server', '198.18.3.25', { kind: 'server' }); host(dev['isb-sw'], 'isb-pc', 'Student PC', '198.18.3.10');
  host(dev['pew-sw'], 'pew-pc', 'Shop PC', '198.18.4.10'); host(dev['uet-sw'], 'uet-pc', 'Hospital PC', '198.18.5.10'); host(dev['gwd-sw'], 'gwd-pc', 'Port PC', '198.18.6.10'); host(dev['mul-sw'], 'mul-pc', 'Farm office PC', '198.18.7.10');
  host(dev['fsd-sw'], 'fsd-pc', 'Textile mill PC', '198.18.8.10'); host(dev['suk-sw'], 'suk-pc', 'Barrage office PC', '198.18.9.10'); host(dev['hyd-sw'], 'hyd-pc', 'School PC', '198.18.10.10'); host(dev['gil-sw'], 'gil-pc', 'Hotel PC', '198.18.11.10'); host(dev['khr-sw'], 'khr-pc', 'Village clinic PC', '198.18.20.10'); host(dev['muz-sw'], 'muz-pc', 'Shawl shop PC', '198.18.12.10');
  // abroad
  const tld = host(dev['mrs-sw'], 'tld', 'Name server of .example', '203.0.113.53', { kind: 'server' }), dnsV = host(dev['mrs-sw'], 'dns-vid', 'Name server of video.example', '203.0.113.54', { kind: 'server' }), video = host(dev['mrs-sw'], 'video', 'Video server', '203.0.113.80', { kind: 'server' });
  const root = host(dev['sin-sw'], 'root', 'Root name server', '198.51.100.53', { kind: 'server' }); host(dev['sin-sw'], 'sin-pc', 'PC in Singapore', '198.51.100.10');

  /* what the servers do */
  dnsServer(root, { below: { example: { ns: 'a.nic.example', addr: '203.0.113.53' } } });
  dnsServer(tld, { zone: { 'a.nic.example': { A: '203.0.113.53' } }, below: { 'lahore.example': { ns: 'ns.lahore.example', addr: '198.18.2.53' }, 'uni.example': { ns: 'ns.uni.example', addr: '198.18.3.53' }, 'video.example': { ns: 'ns.video.example', addr: '203.0.113.54' } } });
  dnsServer(dnsL, { zone: { 'lahore.example': { A: '198.18.2.80' }, 'www.lahore.example': { A: '198.18.2.80' }, 'ns.lahore.example': { A: '198.18.2.53' } } });
  dnsServer(dnsU, { zone: { 'uni.example': { A: '198.18.3.25', MX: ['mail.uni.example'] }, 'mail.uni.example': { A: '198.18.3.25' }, 'ns.uni.example': { A: '198.18.3.53' } } });
  dnsServer(dnsV, { zone: { 'video.example': { A: '203.0.113.80' }, 'ns.video.example': { A: '203.0.113.54' } } });
  dnsResolver(resolver, { roots: ['198.51.100.53'] });
  webServer(web, { '/': { type: 'text/html', text: PAGE }, '/style.css': { type: 'text/css', text: 'h1 { color: #01411c }\r\n' }, '/minar.jpg': { type: 'image/jpeg', bytes: PICTURE }, '/big': { type: 'video/mp4', len: 4e6 } });
  webServer(video, { '/clip': { type: 'video/mp4', len: 1.5e6 }, '/film': { type: 'video/mp4', len: 2e7 } }); webServer(dev.cdn, { '/clip': { type: 'video/mp4', len: 1.5e6 } });
  mailServer(mail, 'mail.uni.example');

  office.rebuild(); // all its cables are plugged in now

  /* helpers for scenarios, the screens and the tests */
  net.routers = Object.keys(CITIES).map(id => dev[id]);
  net.link = key => links.find(l => l.key === key);
  net.cut = key => net.link(key).set(false); net.repair = key => net.link(key).set(true);
  net.use = (protocol, opts = {}) => { net.routing = protocol; for (const id of Object.keys(CITIES)) { if (protocol === 'rip') dev[id].startRip({ ...rip, ...opts }); else dev[id].startOspf({ id: routerId(id), ...opts }); } };
  net.use(routing); sim.runFor(warmMs ?? (routing === 'rip' ? 240000 : 30000)); net.start = sim.now;
  return net;
}
