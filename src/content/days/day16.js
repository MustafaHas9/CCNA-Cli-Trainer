// src/content/days/day16.js — Day 16 pack: VLANs and access ports (JITL Day 16). [P4-04]
CT.define('content/days/day16', [], function () {
  'use strict';

  // SW2 192.168.1.3 (Vlan1) — SW1 — Fa0/1 — R1 192.168.1.1
  var R1 = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'];
  var SW2 = ['hostname SW2', 'interface vlan 1', 'ip address 192.168.1.3 255.255.255.0', 'no shutdown'];

  function lab(role, sw1) {
    return {
      preset: 'campus',
      devices: { R1: { config: R1 }, SW1: { config: ['hostname SW1'].concat(sw1 || []) }, SW2: { config: SW2 } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var CHALLENGES = [
    {
      id: 'd16-cfg-create-vlans', version: 1, type: 'config', day: 16, title: 'Create the department VLANs', difficulty: 1,
      tags: ['vlan'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1'),
      task: 'On SW1, create VLAN 10 named SALES and VLAN 20 named ENGINEERING.',
      hints: ['"vlan <id>" in global configuration mode opens VLAN configuration mode.', 'Then "name <name>".'],
      checks: [
        { rule: 'vlan.exists', device: 'SW1', id: 10, name: 'SALES' },
        { rule: 'vlan.exists', device: 'SW1', id: 20, name: 'ENGINEERING' }
      ],
      solution: { SW1: config(['vlan 10', 'name SALES', 'vlan 20', 'name ENGINEERING']) },
      explanation: 'VLANs are stored in the VLAN database (vlan.dat), separately from the running configuration.'
    },
    {
      id: 'd16-cfg-access-ports', version: 1, type: 'config', day: 16, title: 'Put ports in their VLAN', difficulty: 2,
      tags: ['vlan', 'access-port', 'interface-range'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1', ['vlan 10', 'name SALES']),
      task: 'On SW1, make Fa0/2 and Fa0/3 access ports in VLAN 10.',
      hints: ['"interface range f0/2 - 3" configures both at once.', 'Set the mode to access, then the access VLAN.'],
      checks: [
        { rule: 'switchport', device: 'SW1', interface: 'f0/2', mode: 'access', accessVlan: 10 },
        { rule: 'switchport', device: 'SW1', interface: 'f0/3', mode: 'access', accessVlan: 10 }
      ],
      solution: { SW1: config(['interface range f0/2 - 3', 'switchport mode access', 'switchport access vlan 10']) },
      explanation: 'An access port carries one VLAN, untagged. "switchport mode access" stops it from negotiating a trunk.'
    },
    {
      id: 'd16-trb-wrong-vlan', version: 1, type: 'troubleshoot', day: 16, title: 'The router fell off the network', difficulty: 2,
      tags: ['vlan', 'troubleshooting'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1', ['vlan 10', 'interface f0/1', 'switchport mode access', 'switchport access vlan 10']),
      task: 'R1 (192.168.1.1) can no longer ping SW2 (192.168.1.3). Both belong in VLAN 1. Fix SW1.',
      hints: ['"show vlan brief" lists which ports are in which VLAN.', 'R1 connects to Fa0/1.'],
      checks: [
        { rule: 'switchport', device: 'SW1', interface: 'f0/1', accessVlan: 1 },
        { rule: 'ping', from: 'R1', to: '192.168.1.3', expect: 'success', label: 'R1 can ping SW2 (192.168.1.3)' }
      ],
      solution: { SW1: config(['interface f0/1', 'switchport access vlan 1']) },
      explanation: 'A switch forwards a frame only within its VLAN. With Fa0/1 in VLAN 10, R1 is cut off from everything in VLAN 1.'
    },
    {
      id: 'd16-rec-show-vlan', version: 1, type: 'recall', day: 16, title: 'Which port is where?', difficulty: 1,
      tags: ['show-commands', 'recall', 'vlan'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1'),
      task: 'On SW1, list the VLANs and the access ports in each.',
      hints: ['It is a "show vlan ..." command.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show vlan brief', label: 'SW1 ran "show vlan brief"' }],
      solution: { SW1: ['show vlan brief'] },
      explanation: '"show vlan brief" lists each VLAN with its access ports. Trunk ports do not appear in it.'
    }
  ];

  return { day: 16, title: 'VLANs', challenges: CHALLENGES };
});
