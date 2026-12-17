// src/content/days/day21.js — Day 21 pack: path cost and port priority (JITL Day 21). [P4-06]
CT.define('content/days/day21', [], function () {
  'use strict';

  function lab(role, sw1, sw2) {
    return {
      preset: 'campus-redundant',
      devices: { SW1: { config: ['hostname SW1'].concat(sw1 || []) }, SW2: { config: ['hostname SW2'].concat(sw2 || []) } },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  var SECOND_IS_ROOT = { rule: 'stp.role', device: 'SW2', interface: 'g0/2', vlan: 1, role: 'Root' };

  var CHALLENGES = [
    {
      id: 'd21-cfg-cost', version: 1, type: 'config', day: 21, title: 'Prefer the second uplink by cost', difficulty: 2,
      tags: ['stp', 'path-cost'], blueprint: ['v1.1:2.5'],
      lab: lab('SW2'),
      task: 'SW2 reaches the root over Gi0/1 and blocks Gi0/2. Change a port cost on SW2 so that Gi0/2 becomes its root port.',
      hints: ['The lower total cost wins. A gigabit link costs 4.'],
      checks: [SECOND_IS_ROOT],
      solution: { SW2: config(['interface g0/1', 'spanning-tree cost 10']) },
      explanation: 'Cost is compared first. Raising the cost on Gi0/1 makes the path through Gi0/2 cheaper.'
    },
    {
      id: 'd21-cfg-port-priority', version: 1, type: 'config', day: 21, title: 'Prefer the second uplink from the root', difficulty: 3,
      tags: ['stp', 'port-priority'], blueprint: ['v1.1:2.5'],
      lab: lab('SW1'),
      task: 'Make SW2 use Gi0/2 as its root port by changing only a port priority on SW1, the root.',
      hints: ['With equal cost, SW2 prefers the lower port priority of the sender.', 'Priorities are multiples of 16; the default is 128.'],
      checks: [SECOND_IS_ROOT],
      solution: { SW1: config(['interface g0/2', 'spanning-tree port-priority 64']) },
      explanation: 'With equal cost and the same neighbour, the neighbour port ID (priority, then number) decides.'
    }
  ];

  return { day: 21, title: 'Spanning tree: port roles', challenges: CHALLENGES };
});
