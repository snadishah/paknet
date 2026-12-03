# PAKNET in Cisco Packet Tracer

Nine cities of PAKNET are built in Cisco Packet Tracer 9 with the commands that PAKNET writes: **open `PAKNET.pkt`**. It has 9 routers, 9 switches, 9 PCs and 12 cables between the cities, with the same addresses and the same costs.

![The network in Packet Tracer](pictures/network.jpg)

## What came out
Cisco's routers choose the same ways as PAKNET's. We compared every OSPF route: the network, the next router and the cost.

| Router | All cables work | Multan to Lahore is cut |
|---|---|---|
| Karachi | 18 of 18 the same | 17 of 17 the same |
| Hyderabad | 18 of 18 the same | 17 of 17 the same |
| Sukkur | 17 of 17 the same | 16 of 16 the same |
| Multan | 17 of 17 the same | 17 of 17 the same |
| Faisalabad | 17 of 17 the same | 16 of 16 the same |
| Lahore | 17 of 17 the same | 17 of 17 the same |
| Islamabad | 17 of 17 the same | 16 of 16 the same |
| Peshawar | 18 of 18 the same | 17 of 17 the same |
| Quetta | 17 of 17 the same | 16 of 16 the same |
| **Together** | **156 of 156** | **149 of 149** |

4 of 4 `tracert` runs also show the same routers. What the routers answered is in `cisco-output/`, what PAKNET predicts is in `expected.md`, the pictures are in `pictures/`. `npm run packet-tracer` compares them again, and so does `npm test`.

## Show it (3 minutes)
1. Open `PAKNET.pkt` and wait one minute, until all lights are green. (For a tidier picture: Cisco Packet Tracer → Preferences → switch off **Show Device Model Labels**.)
2. Click the router **Karachi** → **CLI** → Return. Type `enable`, then `show ip ospf neighbor` and `show ip route ospf`. Open `expected.md` next to it.
3. Click **PC Karachi** → **Desktop** → **Command Prompt**. Type `ping 198.18.2.10` (this is PC Lahore) and `tracert 198.18.2.10`. The way is Karachi, Hyderabad, Sukkur, Multan, Lahore.
4. Cut the cable: router **Multan** → **CLI** → `enable`, `configure terminal`, `interface gigabitEthernet 2/0`, `shutdown`, `end`. Two lights turn red.
5. Wait 10 seconds and do the `tracert` again. Now it goes through Faisalabad, like in the scenario "A cable breaks in Punjab".
6. Repair it: the same commands with `no shutdown`. If Packet Tracer asks whether to save, say No.

## Questions you may get
- **What is `[110/166]`?** 110 is how much the router trusts OSPF (a smaller number is trusted more). 166 is the cost: 22 + 39 + 57 + 47 for the four cables, and 1 for the network in Lahore.
- **Why is the first ping lost?** The routers and PCs on the way do not know the MAC addresses yet. They ask with ARP, and the first packet is dropped meanwhile.
- **Why does it say 0 ms?** Packet Tracer does not know how long the cables are. PAKNET does, so there the same ping takes 17.2 ms.
- **Why TTL=123?** The answer starts with 128 and every router takes 1 away. There are 5 routers. After the cut there are 6, so it is 122.
- **What is `FULL/DR`?** FULL: both routers know the same map. DR: on Ethernet, Cisco's routers choose one "designated router". Our cables have only two ends, so PAKNET leaves this out.
- **Why does Quetta have two lines for 10.0.1.0?** Both ways cost 111. Cisco uses both of them, PAKNET keeps one.

## Build it again by hand
You do not need this. It is here in case you are asked how it was made, or want to practise (about 1½ hours).

**1. One city first.** Network Devices → Routers → **PT-Empty**. In the **Physical** tab switch the power off, put the module **PT-ROUTER-NM-1CGE** (one Gigabit port) into slots 0, 1, 2 and 3, and switch the power on. The ports are then called GigabitEthernet0/0, 1/0, 2/0 and 3/0. Add a **2960** switch and a **PC**. Connect them with **Copper Straight-Through**: router to the switch's GigabitEthernet0/1, and the switch's FastEthernet0/1 to the PC. The router's port for the switch is in the table; it is always the one after its last cable to a city.

| Router | Port to the switch |
|---|---|
| Karachi | Gig2/0 |
| Hyderabad | Gig2/0 |
| Sukkur | Gig3/0 |
| Multan | Gig3/0 |
| Faisalabad | Gig3/0 |
| Lahore | Gig3/0 |
| Islamabad | Gig3/0 |
| Peshawar | Gig2/0 |
| Quetta | Gig3/0 |

**2. Copy it.** Select the router, the switch and the PC, then Cmd+C and Cmd+V. The modules and the two cables are copied too.

**3. Cables between the cities.** **Copper Cross-Over**, in this order. Then the next port is always the first free one.

| # | From | Port | To | Port | Cost |
|---|---|---|---|---|---|
| 1 | Karachi | Gig0/0 | Hyderabad | Gig0/0 | 22 |
| 2 | Hyderabad | Gig1/0 | Sukkur | Gig0/0 | 39 |
| 3 | Sukkur | Gig1/0 | Multan | Gig0/0 | 57 |
| 4 | Multan | Gig1/0 | Faisalabad | Gig0/0 | 31 |
| 5 | Multan | Gig2/0 | Lahore | Gig0/0 | 47 |
| 6 | Faisalabad | Gig1/0 | Lahore | Gig1/0 | 18 |
| 7 | Faisalabad | Gig2/0 | Islamabad | Gig0/0 | 38 |
| 8 | Lahore | Gig2/0 | Islamabad | Gig1/0 | 40 |
| 9 | Islamabad | Gig2/0 | Peshawar | Gig0/0 | 21 |
| 10 | Karachi | Gig1/0 | Quetta | Gig0/0 | 89 |
| 11 | Sukkur | Gig2/0 | Quetta | Gig1/0 | 50 |
| 12 | Quetta | Gig2/0 | Peshawar | Gig1/0 | 91 |

**4. Addresses of the PCs.** PC → Desktop → **IP Configuration**. Use this form and not the command `ipconfig`: a gateway typed with `ipconfig` was lost when the window was closed, and then pings arrive but the answers cannot leave.

| PC | IP address | Mask | Default gateway |
|---|---|---|---|
| Karachi | 198.18.1.10 | 255.255.255.0 | 198.18.1.1 |
| Hyderabad | 198.18.10.10 | 255.255.255.0 | 198.18.10.1 |
| Sukkur | 198.18.9.10 | 255.255.255.0 | 198.18.9.1 |
| Multan | 198.18.7.10 | 255.255.255.0 | 198.18.7.1 |
| Faisalabad | 198.18.8.10 | 255.255.255.0 | 198.18.8.1 |
| Lahore | 198.18.2.10 | 255.255.255.0 | 198.18.2.1 |
| Islamabad | 198.18.3.10 | 255.255.255.0 | 198.18.3.1 |
| Peshawar | 198.18.4.10 | 255.255.255.0 | 198.18.4.1 |
| Quetta | 198.18.5.10 | 255.255.255.0 | 198.18.5.1 |

**5. The commands.** Router → **CLI**. Answer `no` to the first question and press Return. Copy everything from `commands/<City>.txt` and press **Paste** at the bottom right. The lights turn green when both ends are done. If you were in the **Config** tab before, type `end` first, because that tab leaves the CLI in configuration mode.
