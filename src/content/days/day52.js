// src/content/days/day52.js — Day 52 pack: first hop redundancy with HSRP. [P4-14]
CT.define('content/days/day52', [], function () {
  'use strict';
  // R1 (10.0.0.1) and R2 (10.0.0.2) are the gateways on SW1; R3 (10.0.0.3) is a host whose default route is the virtual address 10.0.0.254.
  var VIP = '10.0.0.254';
  function gw(name, host, extra) {
    return { config: ['hostname ' + name, 'interface loopback 1', 'ip address 1.1.1.' + host + ' 255.255.255.255', 'interface g0/0', 'ip address 10.0.0.' + host + ' 255.255.255.0', 'no shutdown'].concat(extra || []) };
  }
  function lab(r1, r2) {
    return {
      preset: 'ospf-lan',
      devices: {
        R1: gw('R1', 1, r1), R2: gw('R2', 2, r2),
        R3: { config: ['hostname R3', 'interface g0/0', 'ip address 10.0.0.3 255.255.255.0', 'no shutdown', 'ip route 0.0.0.0 0.0.0.0 ' + VIP] }
      },
      start: { device: 'R1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onR2(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  function state(device, s) { return { rule: 'hsrp.state', device: device, interface: 'GigabitEthernet0/0', group: 1, state: s }; }
  var G = ['interface g0/0', 'standby 1 ip ' + VIP];

  var CHALLENGES = [
    {
      id: 'd52-cfg-hsrp', version: 1, type: 'config', day: 52, title: 'Configure HSRP on two gateways', difficulty: 2,
      tags: ['hsrp', 'fhrp'], blueprint: ['v1.1:3.5'],
      lab: lab(),
      task: 'R1 and R2 are the gateways of 10.0.0.0/24. Create HSRP group 1 with the virtual address 10.0.0.254 on both. R1 must be the active router (priority 110, with preemption); R2 keeps the default priority.',
      hints: ['Under GigabitEthernet0/0 on both routers: "standby 1 ip 10.0.0.254".', 'On R1 also "standby 1 priority 110" and "standby 1 preempt".', 'Give HSRP about ten seconds to elect a router.'],
      checks: [has('R1', ' standby 1 ip ' + VIP), has('R2', ' standby 1 ip ' + VIP), has('R1', ' standby 1 priority 110'), has('R1', ' standby 1 preempt'), state('R1', 'Active'), state('R2', 'Standby'),
        { rule: 'ping', from: 'R3', to: VIP, expect: 'success' }],
      solution: { R1: config(G.concat(['standby 1 priority 110', 'standby 1 preempt'])), R2: onR2(G) },
      explanation: 'The router with the highest priority (then the highest IP) becomes active; the next one is standby. Hosts use the virtual IP as their default gateway, and the active router answers ARP for it with the virtual MAC 0000.0c07.acXX.'
    },
    {
      id: 'd52-cfg-track', version: 1, type: 'config', day: 52, title: 'Track an uplink and lower the priority', difficulty: 3,
      tags: ['hsrp', 'tracking'], blueprint: ['v1.1:3.5'],
      lab: lab(G.concat(['standby 1 priority 110', 'standby 1 preempt']), G.concat(['standby 1 preempt'])),
      task: 'R1 should stop being the active router when its uplink (Loopback1 stands in for it) goes down. Create track object 1 for the line protocol of Loopback1 and make HSRP group 1 on R1 lower its priority by 20 when the object is down.',
      hints: ['"track 1 interface loopback 1 line-protocol" is a global command.', 'Under G0/0: "standby 1 track 1 decrement 20".'],
      checks: [has('R1', 'track 1 interface Loopback1 line-protocol'), has('R1', ' standby 1 track 1 decrement 20'), state('R1', 'Active')],
      solution: { R1: config(['track 1 interface loopback 1 line-protocol', 'interface g0/0', 'standby 1 track 1 decrement 20']) },
      explanation: '110 - 20 = 90 is below the standby router\'s 100, so with preempt on R2 the standby router takes over when the tracked interface fails.'
    },
    {
      id: 'd52-trb-priority', version: 1, type: 'troubleshoot', day: 52, title: 'The wrong router is active', difficulty: 2,
      tags: ['hsrp', 'priority', 'troubleshooting'], blueprint: ['v1.1:3.5'],
      lab: lab(G.concat(['standby 1 priority 110', 'standby 1 preempt']), G.concat(['standby 1 priority 150', 'standby 1 preempt'])),
      task: 'R1 is meant to be the active gateway (it has the better uplink), but R2 is active. Change R1 so that it wins, without touching R2.',
      hints: ['Compare "show standby brief" on both routers.', 'R2\'s priority is 150.'],
      checks: [state('R1', 'Active'), state('R2', 'Standby')],
      solution: { R1: config(['interface g0/0', 'standby 1 priority 200']) },
      explanation: 'Priority decides the election; with preempt on R1 the higher value takes the active role from the current active router.'
    },
    {
      id: 'd52-trb-version', version: 1, type: 'troubleshoot', day: 52, title: 'Both routers think they are active', difficulty: 3,
      tags: ['hsrp', 'version', 'troubleshooting'], blueprint: ['v1.1:3.5'],
      lab: lab(['interface g0/0', 'standby version 2', 'standby 1 ip ' + VIP, 'standby 1 priority 110', 'standby 1 preempt'], ['interface g0/0', 'standby 1 ip ' + VIP]),
      task: 'R1 and R2 are both active for group 1. Find out why they do not see each other and fix R2.',
      hints: ['"show standby" prints the version in the group header.'],
      checks: [state('R1', 'Active'), state('R2', 'Standby')],
      solution: { R2: onR2(['interface g0/0', 'standby version 2']) },
      explanation: 'HSRP version 1 and version 2 use different multicast groups and packet formats, so routers on different versions never form a group.'
    },
    {
      id: 'd52-rec-brief', version: 1, type: 'recall', day: 52, title: 'Summarise the HSRP groups', difficulty: 1,
      tags: ['hsrp', 'show', 'recall'], blueprint: ['v1.1:3.5'],
      lab: lab(G.concat(['standby 1 priority 110', 'standby 1 preempt']), G),
      task: 'On R1, display a one-line summary of every HSRP group (priority, state, active and standby routers, virtual IP).',
      hints: ['"show standby ..." with a short keyword.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show standby brief', label: 'R1 ran "show standby brief"' }],
      solution: { R1: ['show standby brief'] },
      explanation: 'The brief form lists one row per group; a P marks routers configured to preempt.'
    }
  ];

  return { day: 52, title: 'HSRP', challenges: CHALLENGES };
});