# CCNA CLI Trainer roadmap

Updated 2026-12-20.

## Target

The CCNA 200-301 **v1.1** exam only (last test date 2 February 2027). The v2.0 exam is **not a target**: nothing is
planned or built for it, and its objectives in `CCNA-OBJECTIVES.md` are kept for reference.

## Done

- Light Packet Tracer style interface, with appearance settings (terminal theme and size, diagram background, icon colour).
- Labs tab: 15 exam CLI labs and 3 deeper-understanding labs, with tasks, hints, solutions and multiple-choice questions.
- Diagram labels placed automatically so they stay clear of cables; areas and pills centred on their devices.
- Lab PCs open a Windows-style Command Prompt (`ping`, `tracert`, `ipconfig`, `arp -a`) with timed replies and losses.
- Lab progress saved: configs, answers, timer and best scores survive a reload and are included in backups.
- Each lab start varies IP ranges, IPv6 prefixes, VLAN ids and names, and access ports (a setting turns it off).
- LLDP: `lldp run` (off by default), `lldp timer|holdtime|reinit`, per-interface `lldp transmit|receive` (one-way listening works like the real thing),
  `show lldp`, `show lldp neighbors [detail]`, `show lldp interface`. Not yet: `show lldp traffic` and `show lldp entry`.
- Lab diagrams are framed on their own content and the panel takes the diagram's shape, so they are larger and fill the space.
- Tab and `?` offer a word only when something visible sits under it on that device.

## Next (v1.1)

1. Exam mode for labs: a random set, a countdown, no hints or solutions, scored at the end.
2. Say which `show` command would reveal a failed task, without giving the answer.
3. Animate a ping along the cables on the diagram, stopping where it fails.
4. Simulator gaps seen in the labs: `switchport trunk encapsulation dot1q`, `line vty 0 15` (the labs use `0 4` and
   `5 15`), and `service timestamps`.
5. More labs for v1.1 objectives that have none yet, and more variation per lab (router IDs, OSPF areas).

## Not planned

- Anything only on the v2.0 exam: PoE, SCP/SFTP, RA guard, DNS records, packet capture.
- Objectives that are concept only (see `CCNA-OBJECTIVES.md`): they stay as quizzes.
