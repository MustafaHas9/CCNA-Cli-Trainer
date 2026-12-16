// src/content/days/day17.js — Day 17 pack: 802.1Q trunks (JITL Day 17). [P4-04]
CT.define('content/days/day17', [], function () {
  'use strict';

  // SW2 192.168.1.3 (Vlan1) — Gi0/1 ═ Gi0/1 — SW1 — R1 192.168.1.1
  var R1 = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'];
  var SW2 = ['hostname SW2', 'interface vlan 1', 'ip address 192.168.1.3 255.255.255.0', 'no shutdown'];
  var VLANS = ['vlan 10', 'vlan 20', 'exit'];
  var TRUNK = ['interface g0/1', 'switchport mode trunk'];

  function lab(role, sw1, sw2) {
    return {
      preset: 'campus',
      devices: {
        R1: { config: R1 },
        SW1: { config: ['hostname SW1'].concat(sw1 || []) },
        SW2: { config: SW2.concat(['exit'], sw2 || []) }
      },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var REACHES_SW2 = { rule: 'ping', from: 'R1', to: '192.168.1.3', expect: 'success', label: 'R1 can ping SW2 (192.168.1.3)' };

  var CHALLENGES = [
    {
      id: 'd17-cfg-trunk', version: 1, type: 'config', day: 17, title: 'Build a trunk', difficulty: 2,
      tags: ['trunk'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', VLANS, VLANS),
      task: 'Make the link between SW1 and SW2 (Gi0/1 on both) an unconditional trunk.',
      hints: ['Configure both ends.', '"switchport mode trunk".'],
      checks: [
        { rule: 'switchport', device: 'SW1', interface: 'g0/1', mode: 'trunk' },
        { rule: 'switchport', device: 'SW2', interface: 'g0/1', mode: 'trunk' }
      ],
      solution: { SW1: config(TRUNK), SW2: ['enable'].concat(config(TRUNK)) },
      explanation: 'A trunk carries several VLANs over one link by tagging each frame with its VLAN ID (IEEE 802.1Q).'
    },
    {
      id: 'd17-cfg-allowed', version: 1, type: 'config', day: 17, title: 'Allow only what is needed', difficulty: 2,
      tags: ['trunk', 'allowed-vlans'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', VLANS.concat(TRUNK), VLANS.concat(TRUNK)),
      task: 'On SW1, allow only VLANs 1 and 10 on the trunk Gi0/1.',
      hints: ['"switchport trunk allowed vlan <list>".'],
      checks: [{ rule: 'switchport', device: 'SW1', interface: 'g0/1', allowed: '1,10' }, REACHES_SW2],
      solution: { SW1: config(['interface g0/1', 'switchport trunk allowed vlan 1,10']) },
      explanation: 'Limiting a trunk to the VLANs in use keeps unnecessary broadcast traffic off the link.'
    },
    {
      id: 'd17-trb-native-mismatch', version: 1, type: 'troubleshoot', day: 17, title: 'Mismatched natives', difficulty: 3,
      tags: ['trunk', 'native-vlan', 'troubleshooting'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', VLANS.concat(TRUNK), ['vlan 99', 'exit'].concat(TRUNK, ['switchport trunk native vlan 99'])),
      task: 'R1 cannot ping SW2 (192.168.1.3) across the trunk. The native VLAN on this network should be 1. Find and fix the problem.',
      hints: ['Compare "show interfaces trunk" on both switches.'],
      checks: [{ rule: 'switchport', device: 'SW2', interface: 'g0/1', nativeVlan: 1 }, REACHES_SW2],
      solution: { SW2: ['enable'].concat(config(['interface g0/1', 'switchport trunk native vlan 1'])) },
      explanation: 'The native VLAN is sent untagged. If the two ends disagree, untagged frames from one VLAN arrive in another; CDP reports the mismatch.'
    },
    {
      id: 'd17-trb-allowed-list', version: 1, type: 'troubleshoot', day: 17, title: 'The trunk drops management', difficulty: 2,
      tags: ['trunk', 'allowed-vlans', 'troubleshooting'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', VLANS.concat(TRUNK, ['switchport trunk allowed vlan 10,20']), VLANS.concat(TRUNK)),
      task: 'R1 cannot ping SW2 (192.168.1.3), which is managed in VLAN 1. Fix SW1 without removing VLANs 10 and 20 from the trunk.',
      hints: ['Which VLANs does the trunk allow?', '"switchport trunk allowed vlan add <list>" keeps the current list.'],
      checks: [{ rule: 'switchport', device: 'SW1', interface: 'g0/1', allowed: '1,10,20' }, REACHES_SW2],
      solution: { SW1: config(['interface g0/1', 'switchport trunk allowed vlan add 1']) },
      explanation: 'Without "add", "switchport trunk allowed vlan" replaces the whole list.'
    },
    {
      id: 'd17-rec-show-trunk', version: 1, type: 'recall', day: 17, title: 'Check the trunk', difficulty: 1,
      tags: ['show-commands', 'recall', 'trunk'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1', TRUNK),
      task: 'On SW1, show the trunk ports with their native and allowed VLANs.',
      hints: ['It is a "show interfaces ..." command.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show interfaces trunk', label: 'SW1 ran "show interfaces trunk"' }],
      solution: { SW1: ['show interfaces trunk'] },
      explanation: 'The output lists the trunk mode, native VLAN, allowed VLANs and the VLANs actually active on the trunk.'
    }
  ];

  return { day: 17, title: 'Trunking', challenges: CHALLENGES };
});
