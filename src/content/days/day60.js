// src/content/days/day60.js — Day 60 pack: OSPF NSSA and totally NSSA areas. [P4-22]
CT.define('content/days/day60', [], function () {
  'use strict';
  // R2 (area 1) -- R1 (ABR) -- R3 (area 0). R2 owns 172.16.2.1/32, R3 owns 192.168.3.1/32.
  function r1(areaLines) {
    return { config: ['hostname R1', 'interface g0/1', 'ip address 10.1.12.1 255.255.255.0', 'no shutdown', 'interface g0/2', 'ip address 10.0.13.1 255.255.255.0', 'no shutdown',
      'router ospf 1', 'router-id 1.1.1.1', 'network 10.1.12.0 0.0.0.255 area 1', 'network 10.0.13.0 0.0.0.255 area 0'].concat(areaLines || []) };
  }
  function r2(extra) {
    return { config: ['hostname R2', 'interface g0/0', 'ip address 10.1.12.2 255.255.255.0', 'no shutdown', 'interface loopback 1', 'ip address 172.16.2.1 255.255.255.255',
      'router ospf 1', 'router-id 2.2.2.2', 'network 10.1.12.0 0.0.0.255 area 1', 'network 172.16.0.0 0.0.255.255 area 1'].concat(extra || []) };
  }
  function r3() {
    return { config: ['hostname R3', 'interface g0/0', 'ip address 10.0.13.3 255.255.255.0', 'no shutdown', 'interface loopback 1', 'ip address 192.168.3.1 255.255.255.255',
      'router ospf 1', 'router-id 3.3.3.3', 'network 10.0.13.0 0.0.0.255 area 0', 'network 192.168.3.0 0.0.0.255 area 0'] };
  }
  function lab(a, b) { return { preset: 'ospf-triangle', devices: { R1: a, R2: b, R3: r3() }, start: { device: 'R1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onOther(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }
  function learned(device, network, mask, code) { return { rule: 'route.learned', device: device, network: network, mask: mask, code: code }; }
  var DEFAULT = ['0.0.0.0', '0.0.0.0'];

  var CHALLENGES = [
    {
      id: 'd60-cfg-nssa', version: 1, type: 'config', day: 60, title: 'Make area 1 an NSSA', difficulty: 3,
      tags: ['ospf', 'nssa'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(), r2()),
      task: 'Area 1 (R1 and R2) must become a not-so-stubby area. Configure it on both routers and make sure R1 and R2 stay neighbours.',
      hints: ['"area 1 nssa" under "router ospf 1" on both routers; the area type must match on both ends.'],
      checks: [has('R1', ' area 1 nssa', 'router ospf 1'), has('R2', ' area 1 nssa', 'router ospf 1'), { rule: 'ospf.neighbor', device: 'R1', neighbor: '2.2.2.2' }, learned('R2', '192.168.3.1', '255.255.255.255', 'O IA')],
      solution: { R1: config(['router ospf 1', 'area 1 nssa']), R2: onOther(['router ospf 1', 'area 1 nssa']) },
      explanation: 'Like a stub area an NSSA blocks type 5 external LSAs, but it lets an ASBR inside it inject externals as type 7. The ABR translates type 7 into type 5 for the rest of the network. The N bit in the hellos must match on both ends.'
    },
    {
      id: 'd60-trb-mismatch', version: 1, type: 'troubleshoot', day: 60, title: 'No adjacency in area 1', difficulty: 3,
      tags: ['ospf', 'nssa', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(['area 1 nssa']), r2(['area 1 stub'])),
      task: 'R1 treats area 1 as an NSSA but R2 and R1 are not neighbours. Fix R2 without changing R1.',
      hints: ['"show running-config | section ospf" on both routers: look at the "area 1" lines.', 'Stub and NSSA hellos carry different option bits.'],
      checks: [{ rule: 'ospf.neighbor', device: 'R1', neighbor: '2.2.2.2' }, has('R2', ' area 1 nssa', 'router ospf 1')],
      solution: { R2: onOther(['router ospf 1', 'no area 1 stub', 'area 1 nssa']) },
      explanation: 'The area type is negotiated through option bits in hello packets. An NSSA and a stub router never become neighbours.'
    },
    {
      id: 'd60-cfg-nssa-default', version: 1, type: 'config', day: 60, title: 'A default route into the NSSA', difficulty: 3,
      tags: ['ospf', 'nssa', 'default-route'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(['area 1 nssa']), r2(['area 1 nssa'])),
      task: 'Area 1 is an NSSA, but R2 has no default route. Make the ABR R1 send one into the area as a type 7 default.',
      hints: ['The ABR of an NSSA does not originate a default by itself; add a keyword to its "area 1 nssa" line.'],
      checks: [has('R1', ' area 1 nssa default-information-originate', 'router ospf 1'), learned('R2', DEFAULT[0], DEFAULT[1], 'O N2')],
      solution: { R1: config(['router ospf 1', 'area 1 nssa default-information-originate']) },
      explanation: 'Unlike a stub area, a plain NSSA gets no default route automatically. "default-information-originate" makes the ABR inject a type 7 default, shown as O*N2.'
    },
    {
      id: 'd60-cfg-totally', version: 1, type: 'config', day: 60, title: 'A totally NSSA', difficulty: 3,
      tags: ['ospf', 'nssa', 'no-summary'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(['area 1 nssa']), r2(['area 1 nssa'])),
      task: 'Cut down R2\'s routing table: R2 should only know a default route towards R1 instead of the inter-area routes. Do the change on the ABR.',
      hints: ['It is the NSSA equivalent of "stub no-summary".'],
      checks: [has('R1', ' area 1 nssa no-summary', 'router ospf 1'), learned('R2', DEFAULT[0], DEFAULT[1], 'O IA')],
      solution: { R1: config(['router ospf 1', 'area 1 nssa no-summary']) },
      explanation: 'With no-summary the ABR stops sending type 3 summaries into the area and replaces them with one default (O*IA).'
    },
    {
      id: 'd60-cfg-asbr', version: 1, type: 'config', day: 60, title: 'An ASBR inside the NSSA', difficulty: 3,
      tags: ['ospf', 'nssa', 'asbr'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(['area 1 nssa']), r2(['area 1 nssa'])),
      task: 'R2 has the way out of the network. Make R2 advertise a default route into OSPF even without a default route of its own, then check what R3 in area 0 learns.',
      hints: ['"default-information originate always" under the OSPF process of R2.'],
      checks: [has('R2', ' default-information originate always', 'router ospf 1'), learned('R3', DEFAULT[0], DEFAULT[1], 'O E2'), learned('R1', DEFAULT[0], DEFAULT[1], 'O N2')],
      solution: { R2: onOther(['router ospf 1', 'default-information originate always']) },
      explanation: 'The ASBR floods its default as type 7 inside the NSSA (O*N2 on R1). R1, as NSSA ABR, translates it to type 5, so R3 sees it as O*E2.'
    },
    {
      id: 'd60-rec-ospf', version: 1, type: 'recall', day: 60, title: 'Show the area types', difficulty: 1,
      tags: ['ospf', 'show', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(['area 1 nssa']), r2(['area 1 nssa'])),
      task: 'On R1, display the OSPF process details including the area types.',
      hints: ['"show ip ospf".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip ospf', label: 'R1 ran "show ip ospf"' }],
      solution: { R1: ['show ip ospf'] },
      explanation: '"show ip ospf" counts the normal, stub and NSSA areas and describes each area, including the type 7 to type 5 translation on an ABR.'
    }
  ];

  return { day: 60, title: 'OSPF NSSA', challenges: CHALLENGES };
});