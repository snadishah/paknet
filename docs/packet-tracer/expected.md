# What PAKNET predicts

Made by `node scripts/packet-tracer.mjs` with the same routers, cables, addresses and costs. In Packet Tracer the network, the next router and the cost must be the same. The times are not: Packet Tracer does not know how long the cables are. If Cisco shows two lines for one network, both ways cost the same; PAKNET keeps one of them.

## Routes of Karachi (`show ip route ospf`)

| Network | Next router | Cost |
|---|---|---|
| 10.0.2.0/30 | 10.0.1.2 | 61 |
| 10.0.3.0/30 | 10.0.1.2 | 118 |
| 10.0.4.0/30 | 10.0.1.2 | 149 |
| 10.0.5.0/30 | 10.0.1.2 | 165 |
| 10.0.6.0/30 | 10.0.1.2 | 167 |
| 10.0.7.0/30 | 10.0.1.2 | 187 |
| 10.0.8.0/30 | 10.0.1.2 | 205 |
| 10.0.9.0/30 | 10.0.10.2 | 201 |
| 10.0.11.0/30 | 10.0.1.2 | 111 |
| 10.0.12.0/30 | 10.0.10.2 | 180 |
| 198.18.2.0/24 | 10.0.1.2 | 166 |
| 198.18.3.0/24 | 10.0.1.2 | 188 |
| 198.18.4.0/24 | 10.0.10.2 | 181 |
| 198.18.5.0/24 | 10.0.10.2 | 90 |
| 198.18.7.0/24 | 10.0.1.2 | 119 |
| 198.18.8.0/24 | 10.0.1.2 | 150 |
| 198.18.9.0/24 | 10.0.1.2 | 62 |
| 198.18.10.0/24 | 10.0.1.2 | 23 |

## Multan, as PAKNET's own console prints it

```
Codes: C - connected, S - static, R - RIP, O - OSPF

Gateway of last resort is not set

O    10.0.1.0/30        [110/118] via 10.0.3.1, GigabitEthernet0/0
O    10.0.2.0/30        [110/96] via 10.0.3.1, GigabitEthernet0/0
C    10.0.3.0/30        is directly connected, GigabitEthernet0/0
C    10.0.4.0/30        is directly connected, GigabitEthernet1/0
C    10.0.5.0/30        is directly connected, GigabitEthernet2/0
O    10.0.6.0/30        [110/49] via 10.0.4.2, GigabitEthernet1/0
O    10.0.7.0/30        [110/69] via 10.0.4.2, GigabitEthernet1/0
O    10.0.8.0/30        [110/87] via 10.0.5.2, GigabitEthernet2/0
O    10.0.9.0/30        [110/90] via 10.0.4.2, GigabitEthernet1/0
O    10.0.10.0/30       [110/196] via 10.0.3.1, GigabitEthernet0/0
O    10.0.11.0/30       [110/107] via 10.0.3.1, GigabitEthernet0/0
O    10.0.12.0/30       [110/181] via 10.0.4.2, GigabitEthernet1/0
O    198.18.1.0/24      [110/119] via 10.0.3.1, GigabitEthernet0/0
O    198.18.2.0/24      [110/48] via 10.0.5.2, GigabitEthernet2/0
O    198.18.3.0/24      [110/70] via 10.0.4.2, GigabitEthernet1/0
O    198.18.4.0/24      [110/91] via 10.0.4.2, GigabitEthernet1/0
O    198.18.5.0/24      [110/108] via 10.0.3.1, GigabitEthernet0/0
C    198.18.7.0/24      is directly connected, GigabitEthernet3/0
O    198.18.8.0/24      [110/32] via 10.0.4.2, GigabitEthernet1/0
O    198.18.9.0/24      [110/58] via 10.0.3.1, GigabitEthernet0/0
O    198.18.10.0/24     [110/97] via 10.0.3.1, GigabitEthernet0/0
```

## Ways and times

| From, to | Routers on the way (`tracert`) | PAKNET's ping |
|---|---|---|
| PC Karachi to PC Lahore | 198.18.1.1 → 10.0.1.2 → 10.0.2.2 → 10.0.3.2 → 10.0.5.2 → 198.18.2.10 | 17.2 ms |
| PC Karachi to PC Islamabad | 198.18.1.1 → 10.0.1.2 → 10.0.2.2 → 10.0.3.2 → 10.0.4.2 → 10.0.7.2 → 198.18.3.10 | 19.4 ms |
| PC Quetta to PC Lahore | 198.18.5.1 → 10.0.12.2 → 10.0.9.1 → 10.0.8.1 → 198.18.2.10 | 15.8 ms |

## After the cable Multan to Lahore is cut

| From, to | Routers on the way | PAKNET's ping |
|---|---|---|
| PC Karachi to PC Lahore | 198.18.1.1 → 10.0.1.2 → 10.0.2.2 → 10.0.3.2 → 10.0.4.2 → 10.0.6.2 → 198.18.2.10 | 17.5 ms |
| PC Karachi to PC Islamabad | 198.18.1.1 → 10.0.1.2 → 10.0.2.2 → 10.0.3.2 → 10.0.4.2 → 10.0.7.2 → 198.18.3.10 | 19.4 ms |
| PC Quetta to PC Lahore | 198.18.5.1 → 10.0.12.2 → 10.0.9.1 → 10.0.8.1 → 198.18.2.10 | 15.8 ms |

Routes of Karachi now:

| Network | Next router | Cost |
|---|---|---|
| 10.0.2.0/30 | 10.0.1.2 | 61 |
| 10.0.3.0/30 | 10.0.1.2 | 118 |
| 10.0.4.0/30 | 10.0.1.2 | 149 |
| 10.0.6.0/30 | 10.0.1.2 | 167 |
| 10.0.7.0/30 | 10.0.1.2 | 187 |
| 10.0.8.0/30 | 10.0.1.2 | 207 |
| 10.0.9.0/30 | 10.0.10.2 | 201 |
| 10.0.11.0/30 | 10.0.1.2 | 111 |
| 10.0.12.0/30 | 10.0.10.2 | 180 |
| 198.18.2.0/24 | 10.0.1.2 | 168 |
| 198.18.3.0/24 | 10.0.1.2 | 188 |
| 198.18.4.0/24 | 10.0.10.2 | 181 |
| 198.18.5.0/24 | 10.0.10.2 | 90 |
| 198.18.7.0/24 | 10.0.1.2 | 119 |
| 198.18.8.0/24 | 10.0.1.2 | 150 |
| 198.18.9.0/24 | 10.0.1.2 | 62 |
| 198.18.10.0/24 | 10.0.1.2 | 23 |
