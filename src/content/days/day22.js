// src/content/days/day22.js — Day 22 pack: rapid PVST+ and PortFast (JITL Days 21-22). [P4-06]
CT.define('content/days/day22', [], function () {
  'use strict';

  function lab(role, sw1, sw2) {
    return {
      preset: 'campus-redundant',
      devices: { SW1: { config: ['hostname SW1'].concat(sw1 || []) }, SW2: { config: ['hostname SW2'].concat(sw2 || []) } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var CHALLENGES = [
    {
      id: 'd22-cfg-rapid', version: 1, type: 'config', day: 22, title: 'Switch to rapid PVST+', difficulty: 1,
      tags: ['rstp'], blueprint: ['v1.1:2.5'],
      lab: lab('SW1'),
      task: 'Change SW1 to Rapid PVST+.',
      hints: ['It is a "spanning-tree mode" option.'],
      checks: [{ rule: 'running.contains', device: 'SW1', line: 'spanning-tree mode rapid-pvst' }],
      solution: { SW1: config(['spanning-tree mode rapid-pvst']) },
      explanation: 'Rapid PVST+ runs 802.1w per VLAN and converges in seconds instead of up to 50.'
    },
    {
      id: 'd22-cfg-portfast', version: 1, type: 'config', day: 22, title: 'Skip the wait on an edge port', difficulty: 1,
      tags: ['portfast'], blueprint: ['v1.1:2.5'],
      lab: lab('SW1'),
      task: 'Enable PortFast on SW1 FastEthernet0/2, which will connect to a PC.',
      hints: ['It is an interface command.'],
      checks: [{ rule: 'running.contains', device: 'SW1', under: 'interface FastEthernet0/2', line: 'spanning-tree portfast' }],
      solution: { SW1: config(['interface f0/2', 'spanning-tree portfast']) },
      explanation: 'PortFast moves a port straight to forwarding. Use it only toward end hosts.'
    }
  ];

  return { day: 22, title: 'Rapid spanning tree', challenges: CHALLENGES };
});
