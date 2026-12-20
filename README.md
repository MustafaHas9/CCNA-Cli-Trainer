# CCNA CLI Trainer

An offline, single-file practice tool for Cisco IOS CLI recall, inspired by Jeremy's IT Lab *Free CCNA 200-301*
course. The build is one `.html` file you open in Microsoft Edge: no install, no internet, no network requests. Built with Claude Code.

## Status

Version 1.0.0. Target exam: CCNA 200-301 v1.1. Plans are in [docs/ROADMAP.md](docs/ROADMAP.md). What works today:

- Routing: `ip route` (next hop, exit interface, default and floating routes), `show ip route`, `traceroute`, and ping
  forwarded across routers.
- VLANs: the VLAN database, access ports, 802.1Q trunks (native and allowed VLANs), DTP, `show vlan brief`,
  `show interfaces trunk` and `show interfaces switchport`.
- Router on a stick: subinterfaces with `encapsulation dot1q`.
- Spanning tree: per-VLAN root election and port blocking, priority, root primary/secondary, port cost and priority,
  PortFast, and `show spanning-tree`. It converges instantly; the listening and learning states are not simulated.
- EtherChannel: channel-group with LACP, PAgP or on, Port-channel interfaces that push their settings to the
  members, show etherchannel summary, and a bundle that counts as one spanning tree port.
- OSPF (single process, single area): router ospf, network statements and interface-level ip ospf, router ID
  selection, passive interfaces, hello/dead/area/network-type matching, DR/BDR election, cost and ECMP, default-information
  originate, loopbacks, show ip ospf neighbor/interface/summary, show ip protocols, O and O*E2 routes, adjacency syslog.
  Challenge Days 24-26, and sandbox presets with three routers.
- IP access lists: numbered and named, standard and extended (protocol, ports, echo/echo-reply, established, log, remarks,
  sequence numbers), ip access-group in/out, access-class on the VTY lines, match counters, show access-lists,
  show ip interface, ping with source/repeat, traceroute !A. Challenge Days 34-35.
- NAT: ip nat inside/outside, static mappings, pools, overload (PAT, interface or pool), translation table with ICMP flows,
  show ip nat translations/statistics, clear ip nat translation *. Challenge Days 37-38.
- DHCP: excluded addresses and pools (network, default-router, dns-server, domain-name, lease), ip address dhcp clients,
  ip helper-address relay with a reachability check, show ip dhcp binding/pool, default route with AD 254. Challenge Day 28.
- LLDP: lldp run (off by default, unlike CDP), timer / holdtime / reinit, per-interface lldp transmit and receive (a neighbour is heard only when the far end transmits and this end receives), show lldp, show lldp neighbors [detail], show lldp interface, and an lldp.neighbor challenge rule.
- Management: local users (secret/password, privilege), ip domain-name, RSA keys and SSH (crypto key generate rsa, show ip ssh,
  show crypto key mypubkey rsa), login local, transport input, one-line banners, syslog (logging host/buffered/trap/console), NTP
  (ntp master/server, show ntp status/associations, reachability-based sync), SNMP communities. Challenge Days 41-42.
- Switch security: port security (maximum, sticky, static addresses, protect/restrict/shutdown, aging), err-disable with recovery,
  PortFast and BPDU guard, DHCP snooping (trusted ports, rogue-server blocking, binding table), Dynamic ARP Inspection, show port-security,
  show errdisable recovery. Challenge Days 47-48.
- HSRP v1/v2: virtual IP and MAC, priority, preempt (with delay), timers, authentication, interface tracking, election with
  incumbent stickiness, state-change messages, failover for hosts using the virtual gateway, show standby [brief], show track. Challenge Day 52.
- IPv6 basics: ipv6 unicast-routing, global/EUI-64/link-local addresses, ipv6 enable, SLAAC (address autoconfig [default]), static IPv6 routes,
  ND neighbor cache, ping ipv6, show ipv6 interface [brief], show ipv6 route, show ipv6 neighbors. Challenge Day 53.
- OSPFv3: ipv6 router ospf (router-id, passive-interface, default-information originate, auto-cost), per-interface ipv6 ospf <pid> area / cost / priority / timers / network type,
  adjacencies over link-local addresses, DR/BDR election, intra-area and OE2 default routes in show ipv6 route, show ipv6 ospf [neighbor|interface [brief]], show ipv6 protocols. Challenge Day 54.
- Multi-area OSPF: ABR detection, per-area SPF, inter-area (O IA) routes with summed cost, area range summarisation (incl. not-advertise), stub and totally stubby areas
  (O*IA default from the ABR), external defaults across areas, show ip ospf (ABR/ASBR, stub, ranges), show ip ospf border-routers. Challenge Day 55.
- VTP: server / client / transparent / off modes, domain adoption, password (MD5 digest) matching, configuration revision rules (higher revision overwrites), relaying through transparent
  switches, vtp version / pruning flags, client VLAN restrictions, show vtp status|password|counters. Challenge Day 56.
- Layer 3 switching: a Catalyst 3560 model (preset l3-switch) with ip routing, SVIs, routed ports (no switchport), static routes, OSPF and HSRP on SVIs, ACLs on SVIs; the 2960 keeps SVIs but cannot route. Challenge Day 57.
- Spanning tree protection: root guard (root-inconsistent state, ROOTGUARD_BLOCK/UNBLOCK logs, show spanning-tree inconsistentports and summary), loop guard (config and defaults), BPDU filter (per port and by default; a filtered link hides the neighbour), storm-control levels and action with show storm-control. Challenge Day 58.
- AAA: aaa new-model, authentication/authorization/accounting method lists, tacacs server / radius server sub-modes and the older host commands, login authentication on lines. Console logins and enable follow the method lists (local, line, enable, none; server groups are treated as unreachable and skipped, so a list with only a group locks you out). Challenge Day 59.
- OSPF NSSA: area N nssa [default-information-originate] [no-summary], type 7 defaults (O*N2 inside the area, translated to O*E2 by the ABR for other areas), totally NSSA, stub/NSSA hello mismatch, show ip ospf area text. Challenge Day 60.
- VRRP and GLBP: group election with state messages, virtual MACs (0000.5e00.01XX and 0007.b400.XXYY), VRRP owner priority 255 / preemption by default / timers / authentication / tracking, GLBP AVG and forwarders with round-robin, weighted and host-dependent load balancing, show vrrp/glbp [brief]. Challenge Day 61.
- Layer 3 EtherChannel on the 3560: routed Port-channels (no switchport members, channel-group, IP address on the Port-channel, OSPF over it), show etherchannel summary (RU/RD flags), detail and port-channel. Challenge Day 62 (preset l3-channel).
- Multilayer extras: DHCP server, relay (ip helper-address on SVIs) and client on the 3560, IPv6 (ipv6 unicast-routing, SVI/routed-port addresses, ND) and OSPFv3 on the 3560. NAT stays unavailable (the real 3560 has none). Challenge Day 63.
- QoS (MQC) on routers and the 3560: class-map (match dscp / ip dscp / precedence / cos / access-group / protocol / input-interface / any), policy-map classes with priority, bandwidth, police, shape, set, queue-limit, random-detect, fair-queue, service-policy input/output, show class-map / policy-map / policy-map interface (counters are zero). Challenge Day 64.
- Quiz challenges: a new multiple-choice challenge type (no console) with instant marking, hints, stars and spaced review. Day 65: 40 network-fundamentals questions (OSI/TCP-IP, ports, cabling, switching, subnetting, IPv4/IPv6 addressing, wireless, virtualization, topologies).
- Day 66 quizzes: automation, programmability and SDN (planes, controllers, northbound/southbound, REST verbs and status codes, JSON/YAML/XML, YANG/NETCONF, Ansible/Puppet/Chef/Terraform, telemetry). The choices of Days 65-66 are rotated so the right answer varies.
- Day 67 quizzes: security fundamentals (CIA, threats, malware, social engineering, attacks, AAA/TACACS+/RADIUS, VPNs/IPsec, Layer 2 security, firewalls/IPS, WPA2/WPA3, syslog/SNMP/SSH).
- Sandbox: SW1 is now a multilayer Catalyst 3560 (SW2 stays a 2960), so ip routing, SVIs with OSPF/HSRP/DHCP/IPv6 and routed EtherChannels can be tried in the free lab. Saved sandbox configs are replayed onto the new model.
- Multi-area OSPFv3: per-area SPF, ABRs, OI inter-area routes, the ABR line in show ipv6 ospf, area-matched adjacencies. Challenge Day 68.
- Wireless and WLC (Day 69): 24 quizzes (standards, RF, CAPWAP/split-MAC, AP modes, WLC interfaces and QoS, security, roaming) plus switch-side CLI labs (trunk to a WLC, AP access port, WLC LAG with channel-group mode on). The WLC itself is a GUI product and is not simulated.
- EIGRP (classic, one AS): router eigrp, network (wildcard or classful), passive-interface, router-id, maximum-paths/variance (config only), bandwidth and delay on interfaces, composite metric with default K values (D routes, AD 90, ECMP), show ip eigrp neighbors/interfaces/topology, show ip protocols, %DUAL-5-NBRCHANGE messages. Challenge Day 70.
- BGP-4 (IPv4): router bgp, neighbor remote-as / update-source / next-hop-self / ebgp-multihop / shutdown / description, network [mask], eBGP (AD 20) and iBGP (AD 200) sessions, AS-path loop check, iBGP split horizon, unreachable next hops, best path (local, AS-path length, eBGP over iBGP, router ID), show ip bgp / summary / neighbors, %BGP-5-ADJCHANGE. Challenge Day 71.
- The sandbox is two switches and two routers: SW2, SW1, R1, R2 in a line, with two cables between the switches.
- A Packet Tracer–style CLI on a Cisco 2911 router cabled to a Catalyst 2960 switch (Gi0/0 to Fa0/1): `?` help, Tab
  completion, abbreviations, error carets, `--More--` paging, console messages, running vs startup config,
  `copy`/`write`/`erase`/`reload`, interfaces and `interface range`, SVIs and `ip default-gateway`, passwords and
  lines, and the usual `show` commands.
- The lab behaves like a network: link up/down with speed and duplex negotiation (and mismatch errors), console
  messages on both devices, CDP, ping and ARP, and the switch's MAC address table.
- A topology picture with live link lights and one terminal per device.
- **Challenges:** configuration, troubleshooting and command-recall tasks for course Days 4, 6, 8, 9, 11 and 16 to 23,
  each with hints, automatic checking, a solution and an explanation. A spaced-repetition review queue and a Progress tab track
  what you have mastered.
- Your work is saved in the browser and restored on reload, with a Backup dialog (download, copy, import, merge).

Not built yet: see [docs/ROADMAP.md](docs/ROADMAP.md).

This is a recall aid, **not** a simulator: it computes state from configuration and does not model packets or
protocols. Output follows Packet Tracer / IOS 15.x as closely as practical, but is not guaranteed identical.

## Get it running

You need [Node.js](https://nodejs.org/) (no packages to install) only to **build**. The result has no dependencies.

```
git clone <this repository>
cd <folder>
node tools/build.js          # writes dist/ccna-cli-trainer.html
```

Then open `dist/ccna-cli-trainer.html` in Edge. Press Enter at "Press RETURN to get started!".

Other commands:

```
node tools/test.js           # unit and transcript tests
node tools/check.js          # static checks (layering, headers, forbidden APIs)
node tools/browser-test.js   # the same tests in headless Edge
```

See [docs/BUILD.md](docs/BUILD.md) for how the single file is assembled and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the code is organised.

## Saving your work

Progress is stored in Edge on **that** computer. Edge keeps one shared storage area for all local `file://` pages
per browser profile: renaming or moving the file on the same PC keeps your data, but a different PC, a different
Edge profile, InPrivate windows or a "clear data on exit" policy will not. Use **Backup → Download** to keep a
portable copy, and **Backup → Import (Merge)** to combine data from two machines.

## How to use it at work

- The file is self-contained: copy `ccna-cli-trainer.html` anywhere (USB stick, network share, your Downloads folder)
  and double-click it. It opens in Edge from `file://`, needs no install and makes no network requests.
- If you email it to yourself, some mail systems block or rename `.html` attachments. If that happens, zip it first.
  Check that it opens and keeps your progress on the target PC before relying on it.
- Progress lives in that PC's Edge profile (see above). Before you move to another machine, use **Backup →
  Download**, carry the backup file across, and **Backup → Import (Merge)** it there.
- Everything is local. Nothing you type is sent anywhere, and the lab contains no real device names, addresses or
  credentials, so it is safe to use on a managed machine. Check your own IT policy on running local HTML files.

## Keys that differ from a real terminal

Edge does not let pages use Ctrl+W, Ctrl+T or Ctrl+N. Use **Ctrl+Backspace** to delete a word. Ctrl+C copies when
text is selected; otherwise it aborts the line like IOS. Ctrl+Shift+6 breaks a running command. Esc leaves the
terminal so Tab can move between buttons; Esc again returns. The full list is under the **Keys** button.

## Source layout

```
src/boot/      module loader and start-up        src/engine/    parser, help, completion, session, paging
src/model/     devices and config tree           src/commands/  one file per IOS command
src/sim/       derived-state rules               src/store/     saving, migrations, backup
src/ui/        terminal and dialogs              src/app/       composition root
tests/         unit, transcript and browser tests    tools/     build, test and check scripts
```

Comments such as `IOS-BEHAVIOR §11.2` refer to private reference notes that are not part of this repository.

- **Labs:** 18 exam-style labs in two groups (Exam CLI and Deeper understanding), each with a topology diagram, tasks that are
  checked automatically, hints, a solution and multiple-choice questions. Each start varies addresses, VLAN ids and ports (a setting
  turns it off), PCs open a Windows-style Command Prompt, and your work is saved per lab.
- **Appearance:** terminal theme and size, diagram background, icon colour, port labels and link lights are in Settings.
- **Mock exam**: an Exam tab builds a random multiple-choice exam from the quiz packs, with optional timer, topic breakdown and wrong-answer review.
