// src/content/days/day18.js — Day 18 pack: router on a stick (JITL Day 18). [P4-05]
CT.define('content/days/day18', [], function () {
  'use strict';

  // SW2 (management, 192.168.1.3) — trunk — SW1 — trunk — R1 G0/0 (.1 VLAN 1 native, 192.168.10.1 VLAN 10)
  var SW2 = ['hostname SW2', 'interface vlan 1', 'ip address 192.168.1.3 255.255.255.0', 'no shutdown', 'exit',
    'ip default-gateway 192.168.1.1', 'interface g0/1', 'switchport mode trunk'];
  var SW1 = ['hostname SW1', 'vlan 10', 'exit', 'interface g0/1', 'switchport mode trunk'];
  var TRUNK_TO_ROUTER = ['interface f0/1', 'switchport mode trunk'];
  var PORT = ['hostname R1', 'interface g0/0', 'no shutdown'];
  var NATIVE = ['interface g0/0.1', 'encapsulation dot1q 1 native', 'ip address 192.168.1.1 255.255.255.0'];

  function ten(vlanId) { return ['interface g0/0.10', 'encapsulation dot1q ' + vlanId, 'ip address 192.168.10.1 255.255.255.0']; }

  function lab(role, r1, sw1) {
    return {
      preset: 'campus',
      devices: { R1: { config: r1 }, SW1: { config: SW1.concat(sw1 || []) }, SW2: { config: SW2 } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var SUB10 = { rule: 'subif', device: 'R1', interface: 'g0/0.10', vlan: 10, ip: '192.168.10.1' };
  var ROUTED = { rule: 'ping', from: 'SW2', to: '192.168.10.1', expect: 'success', label: 'SW2 (VLAN 1) can ping 192.168.10.1 (VLAN 10)' };

  var CHALLENGES = [
    {
      id: 'd18-cfg-subinterface', version: 1, type: 'config', day: 18, title: 'Add a VLAN to the stick', difficulty: 2,
      tags: ['router-on-a-stick', 'subinterface'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', PORT.concat(NATIVE), TRUNK_TO_ROUTER),
      task: 'On R1, create subinterface G0/0.10 for VLAN 10 with the address 192.168.10.1/24.',
      hints: ['"interface g0/0.10" creates it.', 'Set "encapsulation dot1q <vlan>" before the IP address.'],
      checks: [SUB10, ROUTED],
      solution: { R1: config(ten(10)) },
      explanation: 'Each subinterface handles one VLAN tag on the same cable and is the default gateway for that VLAN.'
    },
    {
      id: 'd18-trb-no-trunk', version: 1, type: 'troubleshoot', day: 18, title: 'The router hears only one VLAN', difficulty: 3,
      tags: ['router-on-a-stick', 'trunk', 'troubleshooting'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', PORT.concat(NATIVE, ten(10))),
      task: 'R1 is configured correctly, but SW2 cannot ping 192.168.10.1. Fix SW1.',
      hints: ['What must the port facing R1 (Fa0/1) be, so that tagged frames pass?'],
      checks: [{ rule: 'switchport', device: 'SW1', interface: 'f0/1', mode: 'trunk' }, ROUTED],
      solution: { SW1: config(TRUNK_TO_ROUTER) },
      explanation: 'A router does not negotiate trunking, so a dynamic auto port stays an access port and drops tagged frames.'
    },
    {
      id: 'd18-trb-wrong-tag', version: 1, type: 'troubleshoot', day: 18, title: 'Wrong number on the tag', difficulty: 2,
      tags: ['router-on-a-stick', 'troubleshooting'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', PORT.concat(NATIVE, ten(100)), TRUNK_TO_ROUTER),
      task: 'G0/0.10 on R1 should serve VLAN 10, but VLAN 10 traffic is not reaching it. Fix R1.',
      hints: ['"show running-config" shows the encapsulation line.'],
      checks: [SUB10],
      solution: { R1: config(ten(10)) },
      explanation: 'The subinterface number is only a label; the VLAN is set by the encapsulation command.'
    }
  ];

  return { day: 18, title: 'Router on a stick', challenges: CHALLENGES };
});
