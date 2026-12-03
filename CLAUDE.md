# PAKNET, for Claude Code

Computer Networks course project (SEECS, NUST), instructor Ms. Maryam Sajjad. **Due Saturday 5 December 2026.** Presentation 7–8 minutes plus a viva. Plan and decisions: `docs/REBUILD.md`. State: `docs/HANDOFF.md`.

## One idea
Send a packet across Pakistan, open it, and see why it went that way. Networking first; the map is the stage.

## Commands
- `npm run build` → `dist/` (three files, opens with a double click). `npm run dev` → http://localhost:5173.
- `npm test` (add `--reporter=dot`), `npm run check:wireshark` (needs Wireshark), `npm run build && npm run check:site`. Slower ones: `npm run check:buttons` (10 min), `node scripts/check-text.mjs 1440x900` (15 min; `ONLY=labs LAB=web,keep` for some scenarios).
- The public site is the repository `snadishah/paknet-live` (GitHub Pages): it holds only the three files of `dist/`.
- `npm run packet-tracer`: the Cisco commands, the steps and the comparison with the real Packet Tracer copy in `docs/packet-tracer/` (`PAKNET.pkt`). A change in OSPF costs, cables or addresses makes that copy old, and then the test fails.
- The ground picture: `python3 scripts/bake-ground.py`; the globe: `python3 scripts/bake-earth.py`.

## Layout
- `src/net/`: pure JavaScript, no DOM, no three.js. `sim.js` (clock, events), `link.js`, `device.js` (switch, hub), `stack.js` (ARP, IP), `host.js`, `router.js`, `tcp.js`, `apps.js` (DNS, HTTP, SMTP, DHCP, voice, Go-Back-N…), `ospf.js`, `rip.js`, `bgp.js`, `encode.js` (frame → bytes and explained fields), `pcap.js`, `describe.js` (Wireshark's words and colours), `cli.js` and `config.js` (Cisco), `pakistan.js` (the normal network), `companies.js` (the BGP world of 2008 and 2021).
- `src/labs/`: a scenario is `{ id, title, book, view, steps: [{ say, do(x), limit }] }`. `x` is `context.js`: `x.go`, `x.send`, `x.panel`, `x.console`, `x.mark`, `x.note`, `x.cut`, `x.packet`, `x.when(test)`, `x.wait(ms)`, `x.fixed(ms per second)`.
- `src/world/`: `stage.js` (camera, labels, mouse), `globe.js`, `country.js`, `city.js`, `room.js`, models in `kit.js`, `landmarks.js`, `buildings.js`, `machines.js`; `flow.js` draws packets; `tags.js` places all text on the map so that nothing overlaps; `furniture.js` fills the rooms; `places.js` says what stands where.
- `src/app/`: `main.js`, `player.js` (slows the clock when a packet is in sight), `bar.js`, `panel.js` and its contents, `labs.js` (plays scenarios).

## Rules
1. Easy English, real terms. One short sentence per step (the test allows 34 words). "Packet", never "parcel".
2. Only the map and the bar are on screen. One panel at a time, opened on request.
3. Colour means protocol (Wireshark's colours). Green = what you can do. Yellow = what you are looking at. Red = lost or cut.
4. No free zoom: World → Pakistan → City → Inside, one step at a time.
5. The site must work offline, from the file system, with no key.
6. Numbers in the text come from the running network, not from memory.
7. Laptop only. Do not work on phone layouts.
8. Never read `dist/`, `node_modules/`, lock files, `.docx`, data JSON or images into context; never print `.env`.
9. Never put `//` comments in the middle of a line.
10. Never force-push. Ask before touching `main` or the public site.

## Facts
`docs/REFERENCES.md` is the source of truth. Anything made up for teaching is listed under "About" in the app.
