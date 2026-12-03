# Build it in Packet Tracer

You build the same nine cities in Cisco Packet Tracer and check that Cisco's routers choose **the same ways** as PAKNET's. About 1½ to 2 hours. For the viva this is the strongest proof you can have.

You need: 9 routers, 9 switches, 9 PCs. Save often (Cmd+S).

## 1. Put the routers (25 min)
1. Bottom left: **Network Devices → Routers → PT-Empty** (the generic empty router). Drag 9 of them onto the screen, roughly where the cities are.
2. Click a router → **Physical** tab. Switch the **power off** (the switch on the picture).
3. Drag the module **PT-ROUTER-NM-1CGE** (one copper Gigabit port) into the free slots, **from slot 0 upwards** (slot 0 is the one that becomes Gig0/0). How many each router needs is in the table below.
4. Switch the power **on** again. In the **Config** tab change the display name to the city.

| Router | Modules |
|---|---|
| Karachi | 3 |
| Hyderabad | 3 |
| Sukkur | 4 |
| Multan | 4 |
| Faisalabad | 4 |
| Lahore | 4 |
| Islamabad | 4 |
| Peshawar | 3 |
| Quetta | 4 |

Check one router first: in the Config tab the ports must be called GigabitEthernet0/0, GigabitEthernet1/0, and so on. If yours are called something else, tell me and I will change the commands.

## 2. Cables between the cities (15 min)
Use **Connections → Copper Cross-Over**. The lights stay red until step 4.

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

## 3. A switch and a PC in every city (20 min)
1. **Switches → 2960**, 9 times. **End Devices → PC**, 9 times.
2. Router to switch: **Copper Straight-Through**, from the router's **last** Gig port to the switch's **GigabitEthernet0/1**.
3. Switch to PC: straight-through, **FastEthernet0/1** to **FastEthernet0**.
4. PC → **Desktop → IP Configuration**:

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

## 4. The commands (15 min)
For each router: click it → **CLI** tab. When it asks *"Would you like to enter the initial configuration dialog?"* type `no` and press Return twice. Then open `commands/<City>.txt`, copy everything, and paste it (right-click → Paste). The green lights come on when both ends are done.

## 5. Check (15 min)
Wait one minute. Then:
1. Karachi → CLI: `enable`, then `show ip ospf neighbor`. You should see its neighbours with the state FULL.
2. `show ip route ospf`. Compare every line with `expected.md`: network, next router, and the second number in the brackets, `[110/…]`.
3. PC Karachi → Desktop → Command Prompt: `ping 198.18.2.10` and `tracert 198.18.2.10`. Compare the routers. The first ping may fail once (that is ARP).
4. Take a screenshot of each for the report.

## 6. Cut a cable (10 min)
1. Multan → CLI: `enable`, `configure terminal`, then the port to Lahore (see the table in step 2): `interface gigabitEthernet …`, `shutdown`, `end`.
2. Wait about 10 seconds. `tracert` again from PC Karachi. It must go through Faisalabad now, as in `expected.md` and as in the scenario "A cable breaks in Punjab".
3. Screenshot. Then `no shutdown` on the same port.

## If something does not work
- **A light stays red:** one end has no commands yet, or the cable is in the wrong port. Hover over the cable to see the ports.
- **No neighbours:** `show ip interface brief`. Both ends of the cable must have addresses that begin with the same three numbers.
- **`% Invalid input`** while pasting: you were not at the prompt `Router>`. Type `end` and paste again.
