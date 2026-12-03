// What is real, what is simplified, and whose pictures these are.
import { $, h } from './dom.js';

const card = () => h('div', { class: 'about' },
  h('h3', {}, 'What is real'), h('p', {}, 'Every packet is built byte by byte, by the rules of the internet. Save the list and open it in Wireshark. DNS, TCP, OSPF, RIP, BGP, NAT and the others really run here; nothing is a recorded film.'), h('p', {}, 'The places of the cities, the sea cables and their lengths, the satellite, and the events of 2008, 2021 and 2025 are real too.'),
  h('h3', {}, 'What is simplified'), h('p', {}, 'Speeds are about 1,000 times smaller and the clock runs slowly, so that you can see single packets. The offices, the exact roads of the fibre and the addresses are made up. The addresses come from ranges that are reserved for tests.'),
  h('h3', {}, 'Pictures and data'), h('p', { class: 'fine' }, 'Earth: NASA Blue Marble. Pakistan: Sentinel-2 cloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0. Heights: Mapzen Terrain Tiles. Sea cables: TeleGeography, CC BY-NC-SA 3.0. Borders: Natural Earth; Jammu and Kashmir is shown as disputed, with the Line of Control as a dashed line. Font: Overpass.'),
  h('p', { class: 'fine' }, 'Computer Networks project, SEECS, NUST. Instructor: Ms. Maryam Sajjad. Book: Kurose and Ross, Computer Networking.'));
export function about(app) { const b = $('#about'); b.onclick = () => { if (app.popFor === b) return app.closePop(); const r = b.getBoundingClientRect(); app.pop(card(), r.right - 474, 0, r.top); app.popFor = b; }; }
