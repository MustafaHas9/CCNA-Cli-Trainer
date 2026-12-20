# CCNA 200-301 objectives and lab priorities

Checked 2026-12-20.

## Which version?

| Version | When | Official PDF |
|---|---|---|
| v1.1 | Last test date 2 February 2027 | https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301-CCNA-v1.1.pdf |
| v2.0 | From 3 February 2027 | https://learningcontent.cisco.com/documents/marketing/exam-topics/200-301_CCNA_v2.0_Exam_Topics_PDF.pdf |

The objective wording and weights below come from those PDFs. The two dates come from search summaries of Cisco's
exam topics page and blog, so confirm them when booking.

## How to read the tables

- **Need the CLI?** is based on the verb in the objective:
  **CLI** (configure, troubleshoot, diagnose, manage, use), **Read** (interpret, identify, verify output),
  **Concept** (describe, explain, compare), **GUI** (not an IOS command line).
- **Priority** is our estimate from the verb and the domain weight. Cisco does not publish how often each objective
  is asked. **P1** = practise as a multi-task lab, **P2** = shorter lab or output reading, **P3** = quiz.
- **Diff** is our judgement, 1 (easy) to 3 (hard).
- **Trainer**: Yes = commands exist, Part = some of it, No = missing. This is a quick search of the code, not an audit.

## What Cisco says about lab items

- Lab items typically appear at the beginning, may take 8-10 minutes each, include tasks from different domains and use
  partial grading. https://blogs.cisco.com/learning/cisco-exam-mythbusters-part-1 (31 March 2026)
- You can skip an item but cannot go back. The device must be configured correctly at the end; `?` and Tab work.
  https://blogs.cisco.com/learning/new-performance-based-lab-exam-items-build-opportunities (2022, including comments)
- Cisco gives no lab count and says nothing about saving the config. Save it anyway.

## Firsthand reports

None yet. No readable candidate report (Reddit or forum) naming CCNA lab topics was found, so nothing here is based on
one. Paste threads you trust and they can be added, marked as anecdotes.

## v1.1 (six domains)

Domains: Network Fundamentals 20%, Network Access 20%, IP Connectivity 25%, IP Services 10%,
Security Fundamentals 15%, Automation and Programmability 10%.

| # | Objective | Need the CLI? | Priority | Diff | Trainer |
|---|---|---|---|---|---|
| 3.4 | Configure and verify single area OSPFv2 (adjacencies, point-to-point, broadcast DR/BDR, router ID) | CLI | P1 | 3 | Yes |
| 3.3 | Configure and verify IPv4 and IPv6 static routing (default, network, host, floating) | CLI | P1 | 2 | Yes |
| 2.1 | Configure and verify VLANs spanning multiple switches (data and voice access, default VLAN, interVLAN) | CLI | P1 | 2 | Yes |
| 2.2 | Configure and verify interswitch connectivity (trunks, 802.1Q, native VLAN) | CLI | P1 | 2 | Yes |
| 2.4 | Configure and verify (Layer 2/Layer 3) EtherChannel (LACP) | CLI | P1 | 2 | Yes |
| 5.6 | Configure and verify access control lists | CLI | P1 | 3 | Yes |
| 1.6 | Configure and verify IPv4 addressing and subnetting | CLI | P1 | 2 | Yes |
| 1.8 | Configure and verify IPv6 addressing and prefix | CLI | P1 | 2 | Yes |
| 5.7 | Configure and verify Layer 2 security (DHCP snooping, DAI, port security) | CLI | P1 | 2 | Yes |
| 4.1 | Configure and verify inside source NAT using static and pools | CLI | P1 | 3 | Yes |
| 3.1 | Interpret the components of routing table | Read | P1 | 2 | Yes |
| 3.2 | Determine how a router makes a forwarding decision (longest match, AD, metric) | Read | P1 | 2 | Yes |
| 2.5 | Interpret basic operations of Rapid PVST+ (roles, states, PortFast, guards) | Read | P1 | 3 | Yes |
| 5.3 | Configure and verify device access control using local passwords | CLI | P2 | 1 | Yes |
| 4.8 | Configure network devices for remote access using SSH | CLI | P2 | 1 | Yes |
| 4.6 | Configure and verify DHCP client and relay | CLI | P2 | 2 | Yes |
| 4.2 | Configure and verify NTP client and server mode | CLI | P2 | 1 | Yes |
| 2.3 | Configure and verify CDP and LLDP | CLI | P2 | 1 | Part (no LLDP) |
| 1.4 | Identify interface and cable issues (collisions, errors, duplex, speed) | Read | P2 | 2 | Part |
| 1.10 | Verify IP parameters for client OS | Read (PC) | P3 | 1 | No |
| 5.10 | Configure and verify WLAN within the GUI using WPA2 PSK | GUI | P3 | 1 | No |
| 2.9 | Interpret the wireless LAN GUI configuration | GUI | P3 | 1 | No |

Concept only (P3, quizzes): 1.1-1.3, 1.5, 1.7, 1.9, 1.11-1.13, 2.6-2.8, 3.5, 4.3-4.5, 4.7, 4.9, 5.1, 5.2, 5.4, 5.5,
5.8, 5.9, 6.1-6.7.

## v2.0 (five domains)

**Not a target.** The trainer covers v1.1 only (see `ROADMAP.md`). This section is kept for reference.

Domains: Network Infrastructure and Connectivity 25%, Switching and Network Access 25%, IP Routing 20%,
Network Services and Security 20%, AI and Network Operations and Management 10%.

| # | Objective | Need the CLI? | Priority | Diff | Trainer |
|---|---|---|---|---|---|
| 2.4 | Troubleshoot basic Layer 2/3 connectivity with show commands, logs, ping, traceroute, packet capture | CLI | P1 | 3 | Part (no captures) |
| 2.1 | Configure switch-to-switch and switch-to-router connectivity (L2/L3 ports, trunks, LACP, SVI) | CLI | P1 | 2 | Yes |
| 2.2 | Configure L2 port attributes for edge hosts (VLAN, PoE, port channel, LACP) | CLI | P1 | 2 | Part (no PoE) |
| 2.5 | Configure Rapid PVST+ (roles, states, PortFast, root/loop/BPDU guard) | CLI | P1 | 3 | Yes |
| 3.3 | Configure single area OSPFv2 and OSPFv3 | CLI | P1 | 3 | Yes |
| 3.2 | Troubleshoot IPv4 and IPv6 static routing | CLI | P1 | 2 | Yes |
| 1.3 | Troubleshoot IPv4 configuration, assignment and subnetting | CLI | P1 | 2 | Yes |
| 1.4 | Troubleshoot IPv6 configuration, assignment and prefix sizing | CLI | P1 | 2 | Yes |
| 1.7 | Troubleshoot DHCPv4 client, server and relay | CLI | P1 | 2 | Yes |
| 4.6 | Configure IPv4 ACLs (standard, extended, numbered, named) | CLI | P1 | 3 | Yes |
| 4.7 | Configure L2 security (DHCP snooping, DAI, storm control, RA guard, port security) | CLI | P1 | 2 | Part (no RA guard) |
| 4.3 | Configure NAT/PAT on IOS XE routers | CLI | P1 | 3 | Yes |
| 3.1 | Interpret a routing table to identify the next hop | Read | P1 | 2 | Yes |
| 4.1 | Configure local usernames and AAA client (TACACS+, RADIUS) | CLI | P2 | 2 | Yes |
| 1.1 | Diagnose interface and cable issues | Read | P2 | 2 | Part |
| 1.6 | Troubleshoot wired and wireless client connectivity (Windows, macOS, Linux) | CLI (PC) | P2 | 2 | No |
| 2.3 | Validate network documentation using CDP and LLDP | Read | P2 | 1 | Part (no LLDP) |
| 3.4 | Interpret HSRP and VRRP status | Read | P2 | 2 | Yes |
| 5.6 | Interpret syslog messages, severity levels and facilities | Read | P2 | 1 | Yes |
| 4.2 | Manage config and software files with SFTP/SCP | CLI | P2 | 1 | No |
| 4.4 | Diagnose DNS record issues | CLI (PC) | P2 | 2 | No |
| 5.5 | Use configuration management such as Ansible to execute commands | CLI (not IOS) | P3 | 2 | No |
| 5.2 | Select a prompt for a generative AI system | Concept | P3 | 1 | No |

Concept only (P3, quizzes): 1.2, 1.5, 4.5, 5.1, 5.3, 5.4.

## Suggested lab order

Core topics that are in both versions, building from easy to hard:

1. VLANs, trunks and inter-VLAN routing
2. IPv4 and IPv6 addressing with static and floating routes
3. EtherChannel and Rapid PVST+
4. OSPF
5. DHCP and Layer 2 security
6. ACLs and NAT/PAT
7. Mixed troubleshooting across several of the above, timed at 10 minutes
