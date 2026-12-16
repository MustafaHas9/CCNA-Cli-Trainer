// src/content/days/day19.js — Day 19 pack: Dynamic Trunking Protocol (JITL Day 19; VTP is not simulated). [P4-05]
CT.define('content/days/day19', [], function () {
  'use strict';

  var SW2 = ['hostname SW2', 'interface vlan 1', 'ip address 192.168.1.3 255.255.255.0', 'no shutdown'];

  function lab(role, sw1) {
    return {
      preset: 'campus',
      devices: { SW1: { config: ['hostname SW1'].concat(sw1 || []) }, SW2: { config: SW2 } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var CHALLENGES = [
    {
      id: 'd19-cfg-desirable', version: 1, type: 'config', day: 19, title: 'Let DTP form the trunk', difficulty: 2,
      tags: ['dtp', 'trunk'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1'),
      task: 'Both ends of the SW1-SW2 link are dynamic auto, so no trunk forms. Change only SW1 Gi0/1 so that it actively negotiates a trunk.',
      hints: ['One of the dynamic modes asks the neighbour to trunk.'],
      checks: [{ rule: 'switchport', device: 'SW1', interface: 'g0/1', mode: 'desirable' }],
      solution: { SW1: config(['interface g0/1', 'switchport mode dynamic desirable']) },
      explanation: 'Dynamic auto waits to be asked; dynamic desirable asks. Auto facing auto stays an access link.'
    },
    {
      id: 'd19-cfg-nonegotiate', version: 1, type: 'config', day: 19, title: 'Trunk without DTP', difficulty: 2,
      tags: ['dtp', 'security'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1'),
      task: 'Make SW1 Gi0/1 a trunk and stop it from sending DTP frames.',
      hints: ['The mode must be static before negotiation can be turned off.', '"switchport nonegotiate".'],
      checks: [
        { rule: 'switchport', device: 'SW1', interface: 'g0/1', mode: 'trunk' },
        { rule: 'running.contains', device: 'SW1', under: 'interface GigabitEthernet0/1', line: 'switchport nonegotiate' }
      ],
      solution: { SW1: config(['interface g0/1', 'switchport mode trunk', 'switchport nonegotiate']) },
      explanation: 'Disabling DTP stops a port from being talked into a trunk, a common hardening step.'
    },
    {
      id: 'd19-rec-switchport', version: 1, type: 'recall', day: 19, title: 'What mode is this port in?', difficulty: 1,
      tags: ['dtp', 'show-commands', 'recall'], blueprint: ['v1.1:2.2'],
      lab: lab('SW1'),
      task: 'On SW1, show the administrative and operational mode of Gi0/1.',
      hints: ['It is a "show interfaces ..." command ending in "switchport".'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show interfaces g0/1 switchport', label: 'SW1 ran "show interfaces g0/1 switchport"' }],
      solution: { SW1: ['show interfaces g0/1 switchport'] },
      explanation: '"Administrative Mode" is what is configured; "Operational Mode" is what DTP settled on.'
    }
  ];

  return { day: 19, title: 'DTP', challenges: CHALLENGES };
});
