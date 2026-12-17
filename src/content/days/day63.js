// src/content/days/day63.js — Day 63 pack: DHCP, IPv6 and OSPFv3 on a multilayer switch. [P4-25]
CT.define('content/days/day63', [], function () {
  'use strict';
  // SW1 (3560): VLAN 10 on Fa0/1 (R1), VLAN 20 on Fa0/2 (R2), routed Gi0/1 to R3 (10.0.30.1/30). R3 is 10.0.30.2.
  var BASE = ['vlan 10', 'vlan 20', 'interface fa0/1', 'switchport mode access', 'switchport access vlan 10', 'interface fa0/2', 'switchport mode access', 'switchport access vlan 20',
    'interface vlan 10', 'ip address 10.0.10.1 255.255.255.0', 'no shutdown', 'interface vlan 20', 'ip address 10.0.20.1 255.255.255.0', 'no shutdown',
    'interface g0/1', 'no switchport', 'ip address 10.0.30.1 255.255.255.252', 'no shutdown', 'exit', 'ip routing'];
  var R3 = ['interface g0/0', 'ip address 10.0.30.2 255.255.255.252', 'no shutdown', 'exit', 'ip route 10.0.20.0 255.255.255.0 10.0.30.1',
    'ip dhcp excluded-address 10.0.20.1 10.0.20.10', 'ip dhcp pool VLAN20', 'network 10.0.20.0 255.255.255.0', 'default-router 10.0.20.1'];
  function lab(sw, r1, r2, r3) {
    return {
      preset: 'l3-switch',
      devices: {
        SW1: { config: ['hostname SW1'].concat(BASE, sw || []) },
        R1: { config: r1 || [] }, R2: { config: ['interface g0/0', 'ip address dhcp', 'no shutdown'].concat(r2 || []) }, R3: { config: r3 || [] }
      },
      start: { device: 'SW1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }

  var CHALLENGES = [
    {
      id: 'd63-cfg-svi-pool', version: 1, type: 'config', day: 63, title: 'The switch as DHCP server', difficulty: 2,
      tags: ['dhcp', 'layer3', 'multilayer'], blueprint: ['v1.1:4.6'],
      lab: lab(null, ['interface g0/0', 'ip address dhcp', 'no shutdown']),
      task: 'R1 is a DHCP client in VLAN 10. On SW1 reserve 10.0.10.1 - 10.0.10.10, then create pool VLAN10 for 10.0.10.0/24 with default router 10.0.10.1 so R1 gets an address.',
      hints: ['Exclude the addresses first: "ip dhcp excluded-address".', 'The pool needs "network" and "default-router".'],
      checks: [has('SW1', 'ip dhcp excluded-address 10.0.10.1 10.0.10.10'), has('SW1', ' network 10.0.10.0 255.255.255.0', 'ip dhcp pool VLAN10'), { rule: 'running.matches', device: 'R1', pattern: '^ ip address dhcp' }],
      solution: { SW1: config(['ip dhcp excluded-address 10.0.10.1 10.0.10.10', 'ip dhcp pool VLAN10', 'network 10.0.10.0 255.255.255.0', 'default-router 10.0.10.1']) },
      explanation: 'A multilayer switch runs the same IOS DHCP server as a router: the pool matches the subnet of the SVI the request arrives on.'
    },
    {
      id: 'd63-cfg-relay', version: 1, type: 'config', day: 63, title: 'Relay DHCP from an SVI', difficulty: 3,
      tags: ['dhcp', 'relay', 'layer3'], blueprint: ['v1.1:4.6'],
      lab: lab(null, null, null, R3),
      task: 'R2 asks for an address in VLAN 20 but the DHCP server is R3 (10.0.30.2), behind the routed port. Make SW1 forward the requests.',
      hints: ['DHCP broadcasts do not cross a layer 3 boundary: use a helper on the client-facing interface.'],
      checks: [has('SW1', ' ip helper-address 10.0.30.2', 'interface Vlan20')],
      solution: { SW1: config(['interface vlan 20', 'ip helper-address 10.0.30.2']) },
      explanation: 'The helper address is configured on the SVI that faces the clients; it turns the broadcast into a unicast to the server.'
    },
    {
      id: 'd63-cfg-ipv6-svi', version: 1, type: 'config', day: 63, title: 'IPv6 on the multilayer switch', difficulty: 2,
      tags: ['ipv6', 'layer3', 'multilayer'], blueprint: ['v1.1:1.8'],
      lab: lab(null, ['ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:db8:10::2/64', 'no shutdown']),
      task: 'Enable IPv6 routing on SW1 and give VLAN 10 the address 2001:db8:10::1/64 so R1 can reach it.',
      hints: ['"ipv6 unicast-routing" is a global command; the address goes on the SVI.'],
      checks: [has('SW1', 'ipv6 unicast-routing'), has('SW1', ' ipv6 address 2001:DB8:10::1/64', 'interface Vlan10')],
      solution: { SW1: config(['ipv6 unicast-routing', 'interface vlan 10', 'ipv6 address 2001:db8:10::1/64']) },
      explanation: 'The 3560 routes IPv6 once "ipv6 unicast-routing" is on, independent of "ip routing"; SVIs and routed ports hold the addresses.'
    }
  ];

  return { day: 63, title: 'Multilayer switch: DHCP and IPv6', challenges: CHALLENGES };
});