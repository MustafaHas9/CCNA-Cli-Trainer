// src/content/days/day68.js - Day 68 pack: multi-area OSPFv3 (ABR, inter-area routes). [P4-31]
CT.define('content/days/day68', [], function () {
  'use strict';
  // R1 -(area 1, 2001:db8:12::/64)- R2 (ABR) -(area 0, 2001:db8:23::/64)- R3
  var HEAD = ['ipv6 unicast-routing', 'ipv6 router ospf 1'];
  var R1 = HEAD.concat(['router-id 1.1.1.1', 'exit', 'interface g0/1', 'ipv6 address 2001:db8:12::1/64', 'ipv6 ospf 1 area 1', 'no shutdown', 'interface loopback 1', 'ipv6 address 2001:db8:1::1/128', 'ipv6 ospf 1 area 1']);
  var R3 = HEAD.concat(['router-id 3.3.3.3', 'exit', 'interface g0/1', 'ipv6 address 2001:db8:23::3/64', 'ipv6 ospf 1 area 0', 'no shutdown', 'interface loopback 1', 'ipv6 address 2001:db8:3::1/128', 'ipv6 ospf 1 area 0']);
  var R2_BASE = HEAD.concat(['router-id 2.2.2.2', 'exit', 'interface g0/0', 'ipv6 address 2001:db8:12::2/64', 'no shutdown', 'interface g0/1', 'ipv6 address 2001:db8:23::2/64', 'no shutdown']);
  function lab(r2) { return { preset: 'ospf-triangle', devices: { R1: { config: R1 }, R2: { config: r2 }, R3: { config: R3 } }, start: { device: 'R2', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var CHALLENGES = [
    {
      id: 'd68-cfg-abr', version: 1, type: 'config', day: 68, title: 'Make R2 an area border router', difficulty: 3,
      tags: ['ospfv3', 'multi-area', 'abr'], blueprint: ['v1.1:3.4'],
      lab: lab(R2_BASE),
      task: 'R1 is in area 1 and R3 in area 0. On R2 enable OSPFv3 process 1 on GigabitEthernet0/0 in area 1 and on GigabitEthernet0/1 in area 0, so R3 learns the loopback of R1.',
      hints: ['"ipv6 ospf 1 area 1" on g0/0 and "ipv6 ospf 1 area 0" on g0/1.'],
      checks: [{ rule: 'ospfv3.neighbor', device: 'R2', neighbor: '1.1.1.1' }, { rule: 'ospfv3.neighbor', device: 'R2', neighbor: '3.3.3.3' }, { rule: 'ipv6.route.learned', device: 'R3', prefix: '2001:db8:1::1/128', code: 'OI' }],
      solution: { R2: config(['interface g0/0', 'ipv6 ospf 1 area 1', 'interface g0/1', 'ipv6 ospf 1 area 0']) },
      explanation: 'A router with interfaces in area 0 and another area is an ABR. It advertises each area into the others as inter-area prefixes (OI routes).'
    },
    {
      id: 'd68-trb-area', version: 1, type: 'troubleshoot', day: 68, title: 'Wrong area on the link to R1', difficulty: 3,
      tags: ['ospfv3', 'multi-area', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab(R2_BASE.concat(['interface g0/0', 'ipv6 ospf 1 area 2', 'interface g0/1', 'ipv6 ospf 1 area 0'])),
      task: 'R2 and R1 never become neighbours. Fix R2 so R3 can reach the loopback of R1 (2001:db8:1::1).',
      hints: ['"show ipv6 ospf interface brief" shows the area of each interface.', 'Both ends of a link must use the same area.'],
      checks: [{ rule: 'ospfv3.neighbor', device: 'R2', neighbor: '1.1.1.1' }, { rule: 'ipv6.route.learned', device: 'R3', prefix: '2001:db8:1::1/128', code: 'OI' }],
      solution: { R2: config(['interface g0/0', 'ipv6 ospf 1 area 1']) },
      explanation: 'Neighbours must agree on the area of the shared link; here R2 used area 2 while R1 uses area 1.'
    },
    {
      id: 'd68-rec-border', version: 1, type: 'recall', day: 68, title: 'Check whether the router is an ABR', difficulty: 1,
      tags: ['ospfv3', 'show', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab(R2_BASE.concat(['interface g0/0', 'ipv6 ospf 1 area 1', 'interface g0/1', 'ipv6 ospf 1 area 0'])),
      task: 'On R2, display the OSPFv3 process summary, which states whether the router is an area border router.',
      hints: ['"show ipv6 ospf".'],
      checks: [{ rule: 'command.executed', device: 'R2', command: 'show ipv6 ospf', label: 'R2 ran "show ipv6 ospf"' }],
      solution: { R2: ['show ipv6 ospf'] },
      explanation: 'show ipv6 ospf prints "It is an area border router" and lists every area with its interface count.'
    }
  ];

  return { day: 68, title: 'Multi-area OSPFv3', challenges: CHALLENGES };
});