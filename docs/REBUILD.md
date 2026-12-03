# PAKNET rebuild (branch `rebuild`, started 3 Dec 2026, due Sat 5 Dec midnight)

The old globe version is saved whole in `../paknet-globe-version (saved 3 Dec)` and as the git tag `globe-version-dec3`.

## One idea
**Send something across Pakistan, open the packet, and see why it went that way.**
Course: Computer Networking, a Top-Down Approach (Kurose & Ross), chapters 1–6. 7–8 minute talk plus a viva.

## What the author asked for
- Real networking depth: Wireshark and Cisco ideas, as many scenarios as possible, in easy wording with the real terms.
- Less text, less clutter, obvious what to do. Must not look AI-made. Not too cartoonish; an original look.
- Globe and satellite kept, but as simple as possible. The old zoom was bad: no free zoom.
- Buildings must look good.

## Decisions (asked and answered, 3 Dec)
- **First screen:** a slowly turning globe, Pakistan lit, one sentence, one button: Start. It flies to Pakistan.
- **Look:** light and clean. White panels, real satellite picture as the map, realistic small buildings. Colour only for packets.
- **On screen:** only the map and one bar at the bottom. Packet, capture list and router console open one at a time, on click.
- **Scenarios:** press Next; one short sentence per step; 3 to 6 steps, about a minute. They end with one line of what you learned and the book chapter, then "Next scenario" or "Play freely".
- **City:** a small 3D model with its real landmark and the 3 or 4 buildings that matter; click one to see the machines inside.
- **Satellite:** PakSat-MM1 connects one far-away village with real packets.
- **Console:** type real Cisco commands; a few buttons type the common ones.
- **Intro:** three small tips on the real screen, each gone once done. No presentation mode in the site.
- **After the site:** Cisco configs for a Packet Tracer copy (the author builds it with steps), slides with a script, the Word report rewritten with new results, a viva sheet.

## Rules for the new code
1. `src/net/` is the network: pure JavaScript, no DOM, no three.js, tested. Every frame can be turned into real bytes.
2. Proof: captures exported by the app open in Wireshark with no malformed packets and no bad checksums (`npm run check:wireshark`).
3. Four fixed views, one step at a time: World → Pakistan → City → Inside. Scroll or click to go in, Back or scroll to go out.
4. No internet needed at run time. The ground is one baked satellite picture.
5. Colour means protocol, and the colours are Wireshark's own. Nothing else is coloured.
6. Easy sentences, real terms. "Packet", not "parcel". One short sentence per step.

## The parts
| Folder | What |
|---|---|
| `src/net/` | packets, links, hosts, switches, routers, TCP, OSPF, RIP, NAT, DHCP, DNS, HTTP, pcap export, Cisco commands |
| `src/labs/` | the scenarios: each is a short script on the real network |
| `src/world/` | the 3D views |
| `src/app/` | the screens: Send, Capture, Packet, Console, Labs |
| `src/routing/bgp.js`, `as-topology.js` | kept from the old version (BGP and the 2008 hijack) |

## Scenarios (by chapter of the book)
1 Internet: ping · traceroute · the four delays · a queue overflows · a flood attack (DDoS) · reading someone's password on the wire
2 Applications: open a website · DNS step by step · DNS cache · one connection or many · a nearby copy (CDN) · send an email · a fake DNS answer · Facebook disappears (2021)
3 Transport: hello and goodbye (SYN, FIN) · ports · UDP call or TCP file · a lost packet comes back · stop-and-wait, Go-Back-N, Selective Repeat · slow start · 9 pm rush (fairness) · Tahoe, Reno, CUBIC · a slow receiver (flow control)
4 Network, data: longest prefix · a packet too big (fragments) · DHCP · NAT · TTL saves the network from a loop · a firewall rule · the satellite link
5 Network, control: a fibre cut inside Pakistan (OSPF) · AAE-1 breaks (2025) · Red Sea cuts (2025) · two confused routers (RIP) · Pakistan takes down YouTube (2008, BGP) · the fix (RPKI)
6 Link: ARP · a switch learns · VLANs · a flipped bit (checksums) · the liar in the office (ARP spoofing)

## Addresses (nobody's real ones)
- City networks: 198.18.x.0/24, from 198.18.0.0/15, reserved for testing (RFC 2544).
- Servers abroad: 203.0.113.0/24, 198.51.100.0/24, 192.0.2.0/24, reserved for documentation (RFC 5737).
- Links between routers: 10.0.n.0/30. Inside the office: 192.168.1.0/24. Names end in `.example` (RFC 2606).
