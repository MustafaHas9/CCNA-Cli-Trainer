// src/content/days/day20.js — Day 20 pack: spanning tree root election (JITL Day 20). [P4-06]
CT.define('content/days/day20', [], function () {
  'use strict';

  // SW1 and SW2 joined twice: Gi0/1 to Gi0/1 and Gi0/2 to Gi0/2. SW1 has the lower MAC address.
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
      id: 'd20-cfg-priority', version: 1, type: 'config', day: 20, title: 'Choose the root bridge', difficulty: 2,
      tags: ['stp', 'root-bridge'], blueprint: ['v1.1:2.5'],
      lab: lab('SW2'),
      task: 'SW1 is the root for VLAN 1 only because of its lower MAC address. Make SW2 the root by changing its bridge priority.',
      hints: ['Lower priority wins. It must be a multiple of 4096.', '"spanning-tree vlan 1 priority <value>".'],
      checks: [{ rule: 'stp.root', device: 'SW2', vlan: 1 }],
      solution: { SW2: config(['spanning-tree vlan 1 priority 4096']) },
      explanation: 'The bridge with the lowest bridge ID (priority, then MAC address) becomes the root. The default priority is 32768 plus the VLAN ID.'
    },
    {
      id: 'd20-cfg-root-primary', version: 1, type: 'config', day: 20, title: 'Root without the arithmetic', difficulty: 1,
      tags: ['stp', 'root-bridge'], blueprint: ['v1.1:2.5'],
      lab: lab('SW2'),
      task: 'Make SW2 the primary root for VLAN 1 using the root macro rather than a priority value.',
      hints: ['"spanning-tree vlan 1 root ...".'],
      checks: [{ rule: 'stp.root', device: 'SW2', vlan: 1 }],
      solution: { SW2: config(['spanning-tree vlan 1 root primary']) },
      explanation: '"root primary" sets the priority to 24576, or 4096 below the current root if that is already lower.'
    },
    {
      id: 'd20-rec-show', version: 1, type: 'recall', day: 20, title: 'Read the tree', difficulty: 1,
      tags: ['stp', 'show-commands', 'recall'], blueprint: ['v1.1:2.5'],
      lab: lab('SW2'),
      task: 'On SW2, show the spanning tree: the root, its own bridge ID and each port role.',
      hints: ['It is a "show ..." command.'],
      checks: [{ rule: 'command.executed', device: 'SW2', command: 'show spanning-tree', label: 'SW2 ran "show spanning-tree"' }],
      solution: { SW2: ['show spanning-tree'] },
      explanation: 'Ports are Root (toward the root), Desg (forwarding away from it) or Altn (blocked).'
    }
  ];

  return { day: 20, title: 'Spanning tree: the root', challenges: CHALLENGES };
});
