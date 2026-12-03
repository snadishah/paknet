// Chapter 2: applications. The web, names, email, and the tricks to make them fast.
import { isQuery, isAnswer, isSyn, isSynAck, isGet, isOk, entry, gap, ms, sec, way, says } from './tools.js';
import { lookup, webGet, webServer, sendMail } from '../net/apps.js';
import { ip, ipStr } from '../net/addr.js';

const from = a => f => isAnswer(f) && f.ip.src === ip(a);
// fetch files one after another, each over its own connection
function oneByOne(x, host, addr, files, done) { const at = x.sim.now, next = i => (i >= files.length ? done(x.sim.now - at) : webGet(x.dev[host], addr, 'www.lahore.example', [files[i]], { keep: false, onDone: () => next(i + 1) })); next(0); }

export default [
  {
    id: 'web', pace: 1.9, title: 'Open a website', book: '2.2 and 6.7',
    steps: [
      { say: 'You type **www.lahore.example** in Hyderabad. Computers need a number, so the PC first asks the **DNS resolver** in Karachi.', do: x => { x.capture('hyd-pc'); x.panel('arrows', { hosts: ['resolver', 'hyd-pc', 'web'], title: 'Opening a website' }); x.s.w = x.send('web', 'hyd-pc', 'web'); x.when(() => entry(x, isAnswer, 'in')); } },
      { say: 'The answer is **198.18.2.80**. Now the PC says hello to that server with **TCP**: SYN, SYN ACK, ACK.', do: x => x.when(() => entry(x, isGet, 'out')) },
      { say: 'Then it asks for the page with **HTTP**. The question is plain text: GET /', do: x => x.when(() => entry(x, isOk, 'in')) },
      { say: 'The page says that it needs a style file and a picture. So there are two more questions over the **same connection**.', do: x => x.when(() => x.s.w.done) },
      { say: x => `Everything is here after **${ms(x.s.w.data.ms)}**. These are all the packets, in Wireshark’s colours.`, do: x => x.panel('packets', { mode: 'list' }) }
    ]
  },
  {
    id: 'dns', title: 'Who knows this name?', book: '2.4', view: ['world'],
    steps: [
      { say: 'Nobody has asked the resolver in Karachi for www.lahore.example before. So it asks a **root** server, here in Singapore.', do: x => { x.capture('resolver'); x.panel('arrows', { hosts: ['resolver', 'root', 'tld', 'dns-lhe'], title: 'Looking up one name' }); lookup(x.dev.pc1, 'www.lahore.example', () => { x.s.done = x.sim.now; }); x.s.at = x.sim.now; x.when(() => entry(x, from('198.51.100.53'), 'in')); } },
      { say: 'The root does not know the address, but it knows who looks after **.example**: a server in Marseille.', do: x => x.when(() => entry(x, from('203.0.113.53'), 'in')) },
      { say: 'Marseille does not know it either, but it knows who owns **lahore.example**. We are sent back home, to Lahore.', do: x => { x.go('country'); x.when(() => entry(x, from('198.18.2.53'), 'in')); } },
      { say: x => `The owner’s server knows the answer. Three questions, **${ms(x.s.done - x.s.at)}** for one name.`, do: x => x.when(() => x.s.done) },
      { say: 'The resolver writes the answer in its **cache**. The next person who asks gets it at once.', do: x => x.panel('table', { what: 'dns', id: 'resolver' }) }
    ]
  },
  {
    id: 'cache', pace: 1.9, title: 'Ask a second time', book: '2.4.2', view: ['city', 'khi'],
    steps: [
      { say: x => `The Office PC asks for a name. The resolver has to ask around the world${x.s.a ? `: **${ms(x.s.a)}**.` : '.'}`, do: x => { lookup(x.dev.pc1, 'www.lahore.example', (_, i) => { x.s.a = i.ms; x.labs.paint(); }); x.when(() => x.s.a); } },
      { say: x => `The Reception PC asks for the same name${x.s.b ? `: **${ms(x.s.b)}**. The resolver remembered it.` : '.'}`, do: x => { lookup(x.dev.pc2, 'www.lahore.example', (_, i) => { x.s.b = i.ms; x.labs.paint(); }); x.when(() => x.s.b); } },
      { say: 'Every answer has a **time to live**, here 300 seconds. After that it is forgotten, so that changes can reach everyone.', do: x => x.panel('table', { what: 'dns', id: 'resolver' }) }
    ]
  },
  {
    id: 'keep', pace: 1.9, title: 'One connection or many?', book: '2.2.2', view: ['world', null, null, 'east'],
    steps: [
      { say: 'Someone in Singapore opens the Lahore page, the old way: **a new connection for each of the 3 files**.', do: x => { x.capture('sin-pc'); x.panel('arrows', { hosts: ['sin-pc', 'web'], title: 'Three connections', max: 80 }); oneByOne(x, 'sin-pc', '198.18.2.80', ['/', '/style.css', '/minar.jpg'], t => { x.s.a = t; }); x.when(() => x.s.a); } },
      { say: x => `That took **${ms(x.s.a)}**. Every file had to say hello first, and every hello is a trip to Pakistan and back.` },
      { say: 'Now the normal way: the connection **stays open** for the next file.', do: x => { x.sim.runFor(6000); x.panel('arrows', { hosts: ['sin-pc', 'web'], title: 'One connection', max: 24 }); webGet(x.dev['sin-pc'], '198.18.2.80', 'www.lahore.example', ['/', '/style.css', '/minar.jpg'], { onDone: r => { x.s.b = r.ms; } }); x.when(() => x.s.b); } },
      { say: x => `Only **${ms(x.s.b)}**. This is called a persistent connection, and all browsers use it.` }
    ]
  },
  {
    id: 'cdn', title: 'A copy next door', book: '2.6.3', view: ['world'], talk: false,
    steps: [
      { say: 'A student in Lahore watches a clip. The server is in **Marseille**, 8,700 km of sea cable away.', do: x => { webGet(x.dev['lhe-pc'], '203.0.113.80', 'video.example', ['/clip'], { onDone: r => { x.s.a = r.ms; } }); x.fixed(350); x.when(() => x.s.a); } },
      { say: x => `1.5 MB took **${sec(x.s.a)}**. The sender must wait for answers, and each answer has to come back through the sea.` },
      { say: 'So the video company puts a **copy in Karachi**. The same clip again.', do: x => { x.go('country'); webGet(x.dev['lhe-pc'], '198.18.1.80', 'video.example', ['/clip'], { onDone: r => { x.s.b = r.ms; } }); x.fixed(120); x.when(() => x.s.b); } },
      { say: x => `**${sec(x.s.b)}**, and nothing went through the sea. Netflix and YouTube do this everywhere. It is called a **CDN**.` }
    ]
  },
  {
    id: 'mail', pace: 1.9, title: 'Send an email', book: '2.3',
    steps: [
      { say: 'Ali in Lahore writes to sana@uni.example. First DNS must say **which computer takes the mail** for uni.example.', do: x => { x.capture('lhe-pc'); x.panel('arrows', { hosts: ['resolver', 'lhe-pc', 'mail'], title: 'Sending an email', max: 80 }); lookup(x.dev['lhe-pc'], 'uni.example', a => { x.s.a = a; }, 'MX'); x.when(() => x.s.a); } },
      { say: 'The mail server in Islamabad. The two computers now have a small chat called **SMTP**: hello, from, to.', do: x => { sendMail(x.dev['lhe-pc'], x.s.a, { helo: 'lahore', from: 'ali@lahore.example', to: 'sana@uni.example', subject: 'Salam', text: 'See you on Monday.', onDone: () => { x.s.end = true; } }); x.when(() => entry(x, says('354'), 'in')); } },
      { say: 'Then the email itself, ended by a line with only a dot. The server says: **accepted**.', do: x => x.when(() => entry(x, says('250 Message'), 'in')) },
      { say: 'Open it: the sender’s name is **just text**. Nobody checked it. That is why fake emails are so easy.', do: x => { x.packet(says('From'), { open: 'SMTP', field: 'From' }); } }
    ]
  },
  {
    id: 'fake', title: 'A fake answer', book: '2.4.3', view: ['room', 'khi', 'office'], options: { officeHub: true },
    steps: [
      { say: 'Ali’s Office PC asks DNS for www.lahore.example. The old hub gives the question to **everyone in the office**.', do: x => { const bad = x.dev.pc2; x.capture('pc1'); webServer(bad, { '/': { type: 'text/html', text: '<h1>Please type your password</h1>' } }); bad.name = 'Reception PC'; bad.overheard = (p, f) => { if (!isQuery(f) || f.ip.src !== x.dev.pc1.card.ip || x.s.sent) return; x.s.sent = true; const q = f.ip.udp.dns; x.sim.in(0.3, () => bad.send(f.ip.src, { proto: 'udp', src: f.ip.dst, udp: { sport: 53, dport: f.ip.udp.sport, dns: { id: q.id, qr: true, rd: true, ra: true, aa: false, name: q.name, type: 'A', answers: [{ name: q.name, type: 'A', ttl: 3600, addr: bad.card.ip, data: bad.address }], authority: [], additional: [], rcode: 0 } } })); }; lookup(x.dev.pc1, 'www.lahore.example', a => { x.s.addr = a; }); x.when(() => x.s.sent); } },
      { say: 'The Reception PC belongs to an attacker. It answers **before the real DNS server** can, and gives its own address.', do: x => { x.note('pc2', 'the attacker'); x.when(() => x.s.addr); } },
      { say: x => `Ali’s PC believes the first answer: **${ipStr(x.s.addr)}**. The packet even says that it comes from the real DNS server.`, do: x => x.packet(isAnswer, { open: 'DNS', first: true }) },
      { say: 'So Ali opens the attacker’s page, and the address bar still says www.lahore.example.', do: x => { x.close(); webGet(x.dev.pc1, x.s.addr, 'www.lahore.example', ['/'], { onPage: () => { x.s.page = true; x.shown(() => x.app.stage.view.screens?.get('pc1')?.text('Please type your password', 'www.lahore.example', '#b92a19')); } }); x.when(() => x.s.page); } },
      { say: 'Two cures: **DNSSEC** signs the answers, and **HTTPS** makes the server prove its name.' }
    ]
  }
];
void [isSyn, isSynAck, gap, way];
