// src/content/days/day61.js — Day 61 pack: first hop redundancy with VRRP and GLBP. [P4-23]
CT.define('content/days/day61', [], function () {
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
  function state(device, proto, s) { return { rule: 'fhrp.state', device: device, interface: 'GigabitEthernet0/0', group: 1, protocol: proto, state: s }; }
  var V = ['interface g0/0', 'vrrp 1 ip ' + VIP];
  var G = ['interface g0/0', 'glbp 1 ip ' + VIP];

  var CHALLENGES = [
    {
      id: 'd61-cfg-vrrp', version: 1, type: 'config', day: 61, title: 'Configure VRRP on two gateways', difficulty: 2,
      tags: ['vrrp', 'fhrp'], blueprint: ['v1.1:3.5'],
      lab: lab(),
      task: 'R1 and R2 are the gateways of 10.0.0.0/24. Create VRRP group 1 with the virtual address 10.0.0.254 on both. R1 must be the master (priority 110); R2 keeps the default priority.',
      hints: ['Under GigabitEthernet0/0: "vrrp 1 ip 10.0.0.254".', 'VRRP preempts by default, so a higher priority on R1 is enough.', 'Give VRRP a few seconds to elect a master.'],
      checks: [has('R1', ' vrrp 1 ip ' + VIP), has('R2', ' vrrp 1 ip ' + VIP), has('R1', ' vrrp 1 priority 110'), state('R1', 'vrrp', 'Master'), state('R2', 'vrrp', 'Backup'), { rule: 'ping', from: 'R3', to: VIP, expect: 'success' }],
      solution: { R1: config(V.concat(['vrrp 1 priority 110'])), R2: onR2(V) },
      explanation: 'The router with the highest priority (then the highest IP) is the master, the others are backups. Unlike HSRP, VRRP preemption is on by default and the virtual MAC is 0000.5e00.01XX.'
    },
    {
      id: 'd61-trb-vrrp-priority', version: 1, type: 'troubleshoot', day: 61, title: 'The wrong VRRP master', difficulty: 2,
      tags: ['vrrp', 'priority', 'troubleshooting'], blueprint: ['v1.1:3.5'],
      lab: lab(V.concat(['vrrp 1 priority 110']), V.concat(['vrrp 1 priority 150'])),
      task: 'R1 is meant to be the VRRP master but R2 holds the role. Change R1 so that it wins, without touching R2.',
      hints: ['Compare "show vrrp brief" on both routers.'],
      checks: [state('R1', 'vrrp', 'Master'), state('R2', 'vrrp', 'Backup')],
      solution: { R1: config(['interface g0/0', 'vrrp 1 priority 200']) },
      explanation: 'The higher priority wins; the preemption that VRRP enables by default hands the master role over at once.'
    },
    {
      id: 'd61-cfg-vrrp-track', version: 1, type: 'config', day: 61, title: 'Track an uplink with VRRP', difficulty: 3,
      tags: ['vrrp', 'tracking'], blueprint: ['v1.1:3.5'],
      lab: lab(V.concat(['vrrp 1 priority 110']), V),
      task: 'R1 should stop being the master when its uplink (Loopback1 stands in for it) goes down. Create track object 1 for the line protocol of Loopback1 and lower the VRRP priority of R1 by 20 when it is down.',
      hints: ['"track 1 interface loopback 1 line-protocol" is a global command.', 'Under G0/0: "vrrp 1 track 1 decrement 20".'],
      checks: [has('R1', 'track 1 interface Loopback1 line-protocol'), has('R1', ' vrrp 1 track 1 decrement 20'), state('R1', 'vrrp', 'Master')],
      solution: { R1: config(['track 1 interface loopback 1 line-protocol', 'interface g0/0', 'vrrp 1 track 1 decrement 20']) },
      explanation: '110 - 20 = 90 is lower than the backup\'s 100, so the backup preempts when the tracked interface fails.'
    },
    {
      id: 'd61-cfg-glbp', version: 1, type: 'config', day: 61, title: 'Configure GLBP on two gateways', difficulty: 2,
      tags: ['glbp', 'fhrp'], blueprint: ['v1.1:3.5'],
      lab: lab(),
      task: 'Create GLBP group 1 with the virtual address 10.0.0.254 on R1 and R2. R1 is the active virtual gateway (priority 110, with preemption); R2 keeps the default priority and becomes the standby.',
      hints: ['Under GigabitEthernet0/0: "glbp 1 ip 10.0.0.254", on R1 also "glbp 1 priority 110" and "glbp 1 preempt".', 'GLBP waits about ten seconds before electing.'],
      checks: [has('R1', ' glbp 1 ip ' + VIP), has('R2', ' glbp 1 ip ' + VIP), has('R1', ' glbp 1 priority 110'), has('R1', ' glbp 1 preempt'), state('R1', 'glbp', 'Active'), state('R2', 'glbp', 'Standby'), { rule: 'ping', from: 'R3', to: VIP, expect: 'success' }],
      solution: { R1: config(G.concat(['glbp 1 priority 110', 'glbp 1 preempt'])), R2: onR2(G) },
      explanation: 'GLBP elects an active virtual gateway (AVG) like HSRP, but the AVG hands out different virtual MACs (0007.b400.01XX) so that every router forwards traffic for some of the hosts.'
    },
    {
      id: 'd61-cfg-glbp-lb', version: 1, type: 'config', day: 61, title: 'Pin each host to one GLBP forwarder', difficulty: 3,
      tags: ['glbp', 'load-balancing'], blueprint: ['v1.1:3.5'],
      lab: lab(G.concat(['glbp 1 priority 110', 'glbp 1 preempt']), G),
      task: 'By default the GLBP AVG hands out the forwarder MACs round-robin. Make it hand every host always the same forwarder, chosen from the host\'s MAC address. Change only R1 (the AVG).',
      hints: ['"glbp 1 load-balancing ?" lists the three methods.'],
      checks: [has('R1', ' glbp 1 load-balancing host-dependent'), state('R1', 'glbp', 'Active')],
      solution: { R1: config(['interface g0/0', 'glbp 1 load-balancing host-dependent']) },
      explanation: 'Round-robin is the default, weighted follows the forwarders\' weightings, host-dependent keeps a host on the same forwarder.'
    },
    {
      id: 'd61-rec-vrrp', version: 1, type: 'recall', day: 61, title: 'Show the VRRP state', difficulty: 1,
      tags: ['vrrp', 'show', 'recall'], blueprint: ['v1.1:3.5'],
      lab: lab(V.concat(['vrrp 1 priority 110']), V),
      task: 'On R1, display a one-line summary of the VRRP groups.',
      hints: ['"show vrrp brief".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show vrrp brief', label: 'R1 ran "show vrrp brief"' }],
      solution: { R1: ['show vrrp brief'] },
      explanation: 'The brief output shows the group, priority, preemption, state, the master address and the virtual address.'
    }
  ];

  return { day: 61, title: 'VRRP and GLBP', challenges: CHALLENGES };
});