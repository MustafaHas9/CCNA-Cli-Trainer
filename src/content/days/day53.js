// src/content/days/day53.js — Day 53 pack: IPv6 addressing and static routing. [P4-15]
CT.define('content/days/day53', [], function () {
  'use strict';
  // R1 and R2 share a segment on SW1 (2001:DB8:12::/64); each owns a loopback prefix the other must learn by static route.
  function lab(r1, r2) {
    return {
      preset: 'ospf-lan',
      devices: {
        R1: { config: ['hostname R1', 'interface g0/0', 'no shutdown'].concat(r1 || []) },
        R2: { config: ['hostname R2', 'interface g0/0', 'no shutdown'].concat(r2 || []) },
        R3: { config: ['hostname R3', 'interface g0/0', 'no shutdown'] }
      },
      start: { device: 'R1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onR2(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  var BASE1 = ['ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:12::1/64', 'interface loopback 1', 'ipv6 address 2001:db8:1::1/64'];
  var BASE2 = ['ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:12::2/64', 'interface loopback 1', 'ipv6 address 2001:db8:2::1/64'];

  var CHALLENGES = [
    {
      id: 'd53-cfg-address', version: 1, type: 'config', day: 53, title: 'Enable IPv6 and address an interface', difficulty: 1,
      tags: ['ipv6', 'addressing'], blueprint: ['v1.1:1.8'],
      lab: lab(),
      task: 'On R1 enable IPv6 routing and give GigabitEthernet0/0 the address 2001:DB8:12::1/64.',
      hints: ['"ipv6 unicast-routing" is a global command.', 'Under the interface: "ipv6 address 2001:DB8:12::1/64".'],
      checks: [has('R1', 'ipv6 unicast-routing'), has('R1', ' ipv6 address 2001:DB8:12::1/64')],
      solution: { R1: config(['ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:12::1/64']) },
      explanation: 'An IPv6 interface always has a link-local FE80::/10 address; the global address is added on top. ipv6 unicast-routing is required for the router to forward IPv6 packets.'
    },
    {
      id: 'd53-cfg-static', version: 1, type: 'config', day: 53, title: 'Static IPv6 routes between two routers', difficulty: 2,
      tags: ['ipv6', 'static-routing'], blueprint: ['v1.1:3.3'],
      lab: lab(BASE1, BASE2),
      task: 'R1 owns 2001:DB8:1::/64 and R2 owns 2001:DB8:2::/64 (their loopbacks). Add static IPv6 routes so each router can reach the other one\'s prefix through the shared segment.',
      hints: ['"ipv6 route 2001:DB8:2::/64 2001:DB8:12::2" on R1.', 'The mirror route goes on R2.'],
      checks: [has('R1', 'ipv6 route 2001:DB8:2::/64 2001:DB8:12::2'), has('R2', 'ipv6 route 2001:DB8:1::/64 2001:DB8:12::1')],
      solution: { R1: config(['ipv6 route 2001:db8:2::/64 2001:db8:12::2']), R2: onR2(['ipv6 route 2001:db8:1::/64 2001:db8:12::1']) },
      explanation: 'Static IPv6 routes work like IPv4 ones: prefix/length plus a next hop on a connected network (administrative distance 1).'
    },
    {
      id: 'd53-cfg-eui', version: 1, type: 'config', day: 53, title: 'EUI-64 addressing', difficulty: 2,
      tags: ['ipv6', 'eui-64'], blueprint: ['v1.1:1.8'],
      lab: lab(BASE1),
      task: 'On R1 configure GigabitEthernet0/1 with the prefix 2001:DB8:99::/64 and let the router build the interface identifier from the MAC address (EUI-64).',
      hints: ['Add the keyword eui-64 to the ipv6 address command.'],
      checks: [has('R1', ' ipv6 address 2001:DB8:99::/64 eui-64')],
      solution: { R1: config(['interface g0/1', 'ipv6 address 2001:db8:99::/64 eui-64']) },
      explanation: 'EUI-64 splits the 48-bit MAC, inserts FFFE in the middle and flips the universal/local bit to make the 64-bit interface ID.'
    },
    {
      id: 'd53-trb-missing-route', version: 1, type: 'troubleshoot', day: 53, title: 'R1 cannot reach the remote prefix', difficulty: 2,
      tags: ['ipv6', 'static-routing', 'troubleshooting'], blueprint: ['v1.1:3.3'],
      lab: lab(BASE1.concat(['ipv6 route 2001:db8:2::/64 2001:db8:12::3']), BASE2.concat(['ipv6 route 2001:db8:1::/64 2001:db8:12::1'])),
      task: 'R1 has an IPv6 route to 2001:DB8:2::/64 but pings to 2001:DB8:2::1 fail. Fix the route on R1.',
      hints: ['Check the next hop in "show ipv6 route".', 'R2 is 2001:DB8:12::2.'],
      checks: [has('R1', 'ipv6 route 2001:DB8:2::/64 2001:DB8:12::2')],
      solution: { R1: config(['no ipv6 route 2001:db8:2::/64 2001:db8:12::3', 'ipv6 route 2001:db8:2::/64 2001:db8:12::2']) },
      explanation: 'The next hop must be a real neighbour on a connected network; 2001:DB8:12::3 does not answer.'
    },
    {
      id: 'd53-rec-route', version: 1, type: 'recall', day: 53, title: 'Display the IPv6 routing table', difficulty: 1,
      tags: ['ipv6', 'show', 'recall'], blueprint: ['v1.1:3.3'],
      lab: lab(BASE1, BASE2),
      task: 'On R1, display the IPv6 routing table.',
      hints: ['"show ipv6 route".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ipv6 route', label: 'R1 ran "show ipv6 route"' }],
      solution: { R1: ['show ipv6 route'] },
      explanation: 'C entries are connected prefixes, L entries the router\'s own /128 addresses, S entries static routes.'
    }
  ];

  return { day: 53, title: 'IPv6', challenges: CHALLENGES };
});