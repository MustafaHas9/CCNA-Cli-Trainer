// src/content/days/day54.js — Day 54 pack: OSPFv3 for IPv6. [P4-16]
CT.define('content/days/day54', [], function () {
  'use strict';
  // R1, R2 and R3 share 2001:DB8:123::/64 on SW1 and each owns a loopback prefix 2001:DB8:N::1/128; router IDs are N.N.N.N.
  function base(n, extra) {
    return {
      config: ['hostname R' + n, 'ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:123::' + n + '/64', 'no shutdown', 'interface loopback 1', 'ipv6 address 2001:db8:' + n + '::1/128'].concat(extra || [])
    };
  }
  function lab(x1, x2, x3) {
    return { preset: 'ospf-lan', devices: { R1: base(1, x1), R2: base(2, x2), R3: base(3, x3) }, start: { device: 'R1', mode: 'priv-exec' } };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onOther(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  function nbr(device, rid) { return { rule: 'ospfv3.neighbor', device: device, neighbor: rid }; }
  function JOINED(n) { return ['ipv6 router ospf 1', 'router-id ' + n + '.' + n + '.' + n + '.' + n, 'interface g0/0', 'ipv6 ospf 1 area 0', 'interface loopback 1', 'ipv6 ospf 1 area 0']; }

  var CHALLENGES = [
    {
      id: 'd54-cfg-ospfv3', version: 1, type: 'config', day: 54, title: 'Bring up OSPFv3 between two routers', difficulty: 2,
      tags: ['ospfv3', 'ipv6'], blueprint: ['v1.1:3.4'],
      lab: lab(null, null, JOINED(3)),
      task: 'R3 already runs OSPFv3. Enable it on R1 (router ID 1.1.1.1) and R2 (router ID 2.2.2.2): create process 1, then enable it in area 0 on GigabitEthernet0/0 and Loopback1 of each router.',
      hints: ['"ipv6 router ospf 1" then "router-id 1.1.1.1".', 'OSPFv3 is enabled per interface: "ipv6 ospf 1 area 0".', 'Give the adjacencies half a minute to form.'],
      checks: [has('R1', 'ipv6 router ospf 1'), has('R1', ' ipv6 ospf 1 area 0'), nbr('R1', '3.3.3.3'), nbr('R2', '3.3.3.3'), nbr('R1', '2.2.2.2')],
      solution: { R1: config(JOINED(1)), R2: onOther(JOINED(2)) },
      explanation: 'OSPFv3 has no network statements: every interface joins with "ipv6 ospf <pid> area <area>". The router ID is still a 32-bit IPv4-style number, taken from an IPv4 address or set by hand.'
    },
    {
      id: 'd54-cfg-routes', version: 1, type: 'config', day: 54, title: 'Learn the remote loopbacks', difficulty: 2,
      tags: ['ospfv3', 'routes'], blueprint: ['v1.1:3.4'],
      lab: lab(null, JOINED(2), JOINED(3)),
      task: 'R2 and R3 run OSPFv3. Configure R1 (router ID 1.1.1.1) so that it learns 2001:DB8:2::1/128 and 2001:DB8:3::1/128 over OSPFv3.',
      hints: ['Loopbacks must run OSPFv3 as well to be advertised.'],
      checks: [{ rule: 'ipv6.route.learned', device: 'R1', prefix: '2001:DB8:2::1/128' }, { rule: 'ipv6.route.learned', device: 'R1', prefix: '2001:DB8:3::1/128' }],
      solution: { R1: config(JOINED(1)) },
      explanation: 'The next hop of an OSPFv3 route is the neighbour\'s link-local address, so the route shows "via FE80::..." and the exit interface.'
    },
    {
      id: 'd54-trb-hello', version: 1, type: 'troubleshoot', day: 54, title: 'No adjacency with R2', difficulty: 2,
      tags: ['ospfv3', 'timers', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab(JOINED(1), JOINED(2).concat(['interface g0/0', 'ipv6 ospf hello-interval 5']), JOINED(3)),
      task: 'R1 sees R3 but not R2. Find the difference on R2 and fix R2.',
      hints: ['"show ipv6 ospf interface g0/0" shows the timers.', 'Hello and dead intervals must match.'],
      checks: [nbr('R1', '2.2.2.2'), nbr('R2', '3.3.3.3')],
      solution: { R2: onOther(['interface g0/0', 'no ipv6 ospf hello-interval']) },
      explanation: 'OSPFv3 uses the same hello/dead matching rule as OSPFv2: a neighbour with other timers is ignored.'
    },
    {
      id: 'd54-trb-passive', version: 1, type: 'troubleshoot', day: 54, title: 'A passive interface on the shared segment', difficulty: 2,
      tags: ['ospfv3', 'passive-interface', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab(JOINED(1), ['ipv6 router ospf 1', 'router-id 2.2.2.2', 'passive-interface g0/0', 'interface g0/0', 'ipv6 ospf 1 area 0', 'interface loopback 1', 'ipv6 ospf 1 area 0'], JOINED(3)),
      task: 'R2 never becomes a neighbour of R1 and R3. Fix R2 without removing OSPFv3 from the interface.',
      hints: ['Look at "show ipv6 protocols" or the running config on R2.'],
      checks: [nbr('R1', '2.2.2.2'), nbr('R3', '2.2.2.2')],
      solution: { R2: onOther(['ipv6 router ospf 1', 'no passive-interface g0/0']) },
      explanation: 'A passive interface advertises its prefixes but sends no hellos, so no adjacency can form on it.'
    },
    {
      id: 'd54-cfg-default', version: 1, type: 'config', day: 54, title: 'Originate a default route', difficulty: 3,
      tags: ['ospfv3', 'default-route'], blueprint: ['v1.1:3.4'],
      lab: lab(JOINED(1), JOINED(2), JOINED(3)),
      task: 'Make R3 advertise a default route into OSPFv3 even though it has no default route of its own, so R1 learns ::/0 as an external route.',
      hints: ['"default-information originate always" under the ipv6 router ospf process.'],
      checks: [has('R3', ' default-information originate always'), { rule: 'ipv6.route.learned', device: 'R1', prefix: '::/0', code: 'O' }],
      solution: { R3: onOther(['ipv6 router ospf 1', 'default-information originate always']) },
      explanation: 'The default route is an external type 2 route (OE2 in the table) with a metric that stays the same across the area.'
    },
    {
      id: 'd54-rec-neighbor', version: 1, type: 'recall', day: 54, title: 'List the OSPFv3 neighbours', difficulty: 1,
      tags: ['ospfv3', 'show', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab(JOINED(1), JOINED(2), JOINED(3)),
      task: 'On R1, display the OSPFv3 neighbour table.',
      hints: ['"show ipv6 ospf neighbor".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ipv6 ospf neighbor', label: 'R1 ran "show ipv6 ospf neighbor"' }],
      solution: { R1: ['show ipv6 ospf neighbor'] },
      explanation: 'The table shows the neighbour router ID, state (FULL/DR and so on) and the neighbour\'s interface ID instead of its IP address.'
    }
  ];

  return { day: 54, title: 'OSPFv3', challenges: CHALLENGES };
});