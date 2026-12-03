// What a person can send, in free play and in the scenarios. Every one of them is a real program
// on a simulated computer (src/net/apps.js, host.js) and tells us in plain words how it ended.
import { lookup, webGet, sendMail, voiceCall } from '../net/apps.js';
import { ms, size } from './dom.js';

const SITES = [{ id: 'web', host: 'www.lahore.example', name: 'www.lahore.example', small: 'Web server in Lahore' }, { id: 'video', host: 'video.example', name: 'video.example', small: 'Video server in Marseille' }];
export const KINDS = {
  ping: { name: 'Ping', small: 'Are you there? Yes, I am here.' },
  trace: { name: 'Traceroute', small: 'Which routers are on the way?' },
  web: { name: 'Web page', small: 'DNS, then TCP, then HTTP', sites: true },
  file: { name: 'Big download', small: 'Watch TCP find its speed', sites: true },
  mail: { name: 'Email', small: 'SMTP, a chat between computers', only: 'mail' },
  call: { name: 'Phone call', small: '50 small UDP packets a second' }
};
export const sites = () => SITES;
const cityOf = (app, id) => app.whereText(id);

// returns a job; done(text, data) is called when it has ended
export function start(app, kind, fromId, toId, done = () => {}) {
  const net = app.net, from = net.dev[fromId], to = net.dev[toId], job = app.player.job(kind); let ended = false;
  const end = (text, data) => { if (ended) return; ended = true; job.done(); done(text, data); }; const toName = to.name;
  if (from.ip == null) { end(`${from.name} has no address yet. Ask for one with DHCP first.`); return job; }
  if (kind === 'ping') from.ping(to.card ? to.address : to.ports[0].ip, { count: 1, onDone: r => end(r.got ? `${toName} answered in ${ms(r.times[0])}.` : `No answer from ${toName}.`, r) });
  if (kind === 'trace') from.traceroute(to.address, { onDone: hops => { const names = hops.filter(x => !x.end).map(x => app.nameOfIp(x.from)); end(hops[hops.length - 1]?.end ? `${names.length} router${names.length === 1 ? '' : 's'} on the way: ${names.join(', ')}.` : `It stopped after ${names.join(', ') || 'the first step'}.`, hops); } });
  if (kind === 'call') voiceCall(from, to, { seconds: 2, onDone: r => end(r.got ? `${r.got} of ${r.sent} voice packets arrived, ${ms(r.delays.reduce((a, b) => a + b, 0) / r.got)} each way.` : 'Nobody heard anything.', r) });
  if (kind === 'mail') lookup(from, 'uni.example', addr => { if (!addr) return end('The name uni.example could not be found.'); sendMail(from, addr, { helo: from.id, from: 'ali@lahore.example', to: 'sana@uni.example', subject: 'Salam', text: 'See you on Monday.', onDone: () => end('The email is in Sana’s mailbox at uni.example.') }); }, 'MX');
  if (kind === 'web' || kind === 'file') { const site = SITES.find(s => s.id === toId) || { host: to.address }; const paths = kind === 'file' ? [toId === 'video' ? '/clip' : '/big'] : toId === 'video' ? ['/clip'] : ['/', '/style.css', '/minar.jpg']; const at = net.sim.now; lookup(from, site.host, addr => { if (!addr) return end(`The name ${site.host} could not be found.`); const got = []; const conn = webGet(from, addr, site.host, paths, { onPage: (p, i) => { got.push(i); if (p === '/minar.jpg') app.pageLoaded?.(from); if (!/ 200 /.test(i.status)) end(`The server says: ${i.status.replace(/^HTTP\/1.1 /, '')}.`); }, onFail: () => end('The connection broke.'), onDone: r => { const bytes = got.reduce((a, g) => a + g.bytes, 0); end(kind === 'file' || toId === 'video' ? `${size(bytes)} in ${(r.ms / 1000).toFixed(1)} seconds: ${(bytes * 8 / r.ms / 1000).toFixed(1)} Mbit/s.` : `The page is here after ${ms(net.sim.now - at)}: ${got.length} files.`, { ms: net.sim.now - at, bytes }); } }); job.conn = conn; app.lastConn = conn; }); }
  return job;
}
export { cityOf };
