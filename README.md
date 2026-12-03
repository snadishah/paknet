# PAKNET

**Send a packet across Pakistan, open it, and see why it went that way.**

A Computer Networks project (SEECS, NUST). The network in it is not a film: every packet is built byte by byte by the rules of the internet, and the real Wireshark opens what it saves.

**Live:** https://snadishah.github.io/paknet-live/

## Open it
Build once, then double-click `dist/index.html`. It needs no internet and no server.

```bash
npm install
npm run build
```

`npm run dev` rebuilds after every save and serves http://localhost:5173.

## What is in it
- **Four views:** the Earth, Pakistan, a city, the inside of a building. Click or scroll to go in, scroll out or Escape to go back.
- **Send:** ping, traceroute, web page, big download, email, phone call, between any two computers.
- **Open any packet:** its layers, every field with one sentence of explanation, and the real bytes.
- **Packet list** in Wireshark's colours, saved as `.pcap` for the real Wireshark.
- **Consoles:** type Cisco commands on the routers (`sh ip ro`, `conf t`, `ip route …`, `access-list …`), and `ping`, `tracert`, `ipconfig`, `nslookup` on the computers.
- **51 scenarios** in the order of the book (Kurose & Ross, chapters 1 to 6). Each is 3 to 6 short steps on the real network.

## Proof
| Command | What it proves |
|---|---|
| `npm test` | 82 tests: the network does what the books say, and every step of every scenario really happens |
| `npm run check:wireshark` | Wireshark (tshark) accepts all our packets: nothing malformed, no wrong checksum |
| `npm run check:site` | The built site works with a real mouse and keyboard at three laptop sizes, with no errors and no internet |
| `npm run check:buttons` | Every button, sign and command does something |
| `npm run check:text` | No text covers other text, on any screen or in any scenario, also while packets move (about 40 minutes) |

## The code
| Folder | What |
|---|---|
| `src/net/` | The network. Plain JavaScript, no screen. Ethernet, ARP, IP, ICMP, UDP, TCP (Tahoe, Reno, CUBIC), DNS, HTTP, SMTP, DHCP, NAT, OSPF, RIP, BGP, VLANs, access lists, pcap files, Cisco commands |
| `src/labs/` | The scenarios, one file per chapter |
| `src/world/` | The 3D views, all models made in code |
| `src/app/` | The screens |

What is real and what is simplified is written in the app under **About**, and with sources in `docs/REFERENCES.md`.

The older globe version is the git tag `globe-version-dec3`.
