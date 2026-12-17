// src/content/days/day26.js — Day 26 pack: OSPF costs, passive interfaces and default routes (JITL Day 26). [P4-08]
CT.define('content/days/day26', [], function () {
  'use strict';
  // R1 - R2 10.0.12.0/30, R1 - R3 10.0.13.0/30, R2 - R3 10.0.23.0/30; loopbacks 1.1.1.1, 2.2.2.2, 3.3.3.3.
  var PORTS = {
    R1: [['g0/1', '10.0.12.1'], ['g0/2', '10.0.13.1']],
    R2: [['g0/0', '10.0.12.2'], ['g0/1', '10.0.23.1']],
    R3: [['g0/0', '10.0.13.2'], ['g0/1', '10.0.23.2']]
  };
  var LOOP = { R1: '1.1.1.1', R2: '2.2.2.2', R3: '3.3.3.3' };

  function addressing(role, loopback) {
    var lines = ['hostname ' + role, 'interface loopback 0', 'ip address ' + (loopback || LOOP[role]) + ' 255.255.255.255'];
    PORTS[role].forEach(function (p) { lines.push('interface ' + p[0], 'ip address ' + p[1] + ' 255.255.255.252', 'no shutdown'); });
    return lines;
  }

  function ospf(role, extra) {
    return ['router ospf 1', 'router-id ' + LOOP[role], 'network 10.0.0.0 0.255.255.255 area 0', 'network ' + LOOP[role] + ' 0.0.0.0 area 0'].concat(extra || []);
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function as(role, start, lines) { return role === start ? config(lines) : ['enable'].concat(config(lines)); }

  // devices: per-role extra lines; the roles listed in `running` get OSPF.
  function lab(start, running, extra, loopbackOfR1) {
    var devices = {};
    ['R1', 'R2', 'R3'].forEach(function (role) {
      var lines = addressing(role, role === 'R1' ? loopbackOfR1 : null);
      if (running.indexOf(role) !== -1) lines = lines.concat(ospf(role));
      devices[role] = { config: lines.concat((extra && extra[role]) || []) };
    });
    return { preset: 'ospf-triangle', devices: devices, start: { device: start, mode: 'priv-exec' } };
  }

  function sees(device, neighbor) { return { rule: 'ospf.neighbor', device: device, neighbor: neighbor }; }
  var ALL = ['R1', 'R2', 'R3'];

  var CHALLENGES = [
    {
      id: 'd26-cfg-cost', version: 1, type: 'config', day: 26, title: 'Steer traffic with cost', difficulty: 3,
      tags: ['ospf', 'cost'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ALL),
      task: 'R1 reaches R2\'s loopback (2.2.2.2) directly over G0/1. Make R1 prefer the path through R3 by raising the OSPF cost of G0/1 (do not shut it down).',
      hints: ['The direct path costs 2 in total; the path through R3 costs 3.', '"ip ospf cost <n>" on the interface.'],
      checks: [{ rule: 'route.learned', device: 'R1', network: '2.2.2.2', mask: '255.255.255.255', via: '10.0.13.2' }, sees('R1', '2.2.2.2')],
      solution: { R1: config(['interface g0/1', 'ip ospf cost 50']) },
      explanation: 'SPF picks the lowest total cost. The cost of a Gigabit link is 1 with the default 100 Mb/s reference bandwidth, so every hop looks equal until you set it.'
    },
    {
      id: 'd26-cfg-reference-bandwidth', version: 1, type: 'config', day: 26, title: 'Tell fast links apart', difficulty: 2,
      tags: ['ospf', 'cost', 'reference-bandwidth'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ALL),
      task: 'With the default reference bandwidth every Gigabit link costs 1, the same as a 100 Mb/s link. Set the reference bandwidth to 1000 Mb/s on all three routers.',
      hints: ['"auto-cost reference-bandwidth <Mb/s>" in the OSPF process.', 'Do it on every router so costs stay consistent.'],
      checks: ALL.map(function (r) { return { rule: 'running.contains', device: r, under: 'router ospf 1', line: 'auto-cost reference-bandwidth 1000' }; }),
      solution: { R1: config(['router ospf 1', 'auto-cost reference-bandwidth 1000']), R2: ['enable'].concat(config(['router ospf 1', 'auto-cost reference-bandwidth 1000'])), R3: ['enable'].concat(config(['router ospf 1', 'auto-cost reference-bandwidth 1000'])) },
      explanation: 'Cost = reference bandwidth / interface bandwidth. The default reference of 100 Mb/s cannot distinguish 100 Mb/s from 1 Gb/s or faster, so raise it consistently everywhere.'
    },
    {
      id: 'd26-cfg-passive', version: 1, type: 'config', day: 26, title: 'No hellos toward the LAN', difficulty: 2,
      tags: ['ospf', 'passive-interface'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ALL),
      task: 'R1 advertises its loopback 0 as a stand-in for a user LAN. Make Loopback0 passive, without losing any neighbour.',
      hints: ['"passive-interface <interface>" in the OSPF process.'],
      checks: [{ rule: 'running.contains', device: 'R1', under: 'router ospf 1', line: 'passive-interface Loopback0' }, sees('R1', '2.2.2.2'), sees('R1', '3.3.3.3')],
      solution: { R1: config(['router ospf 1', 'passive-interface Loopback0']) },
      explanation: 'A passive interface is still advertised but sends and accepts no hellos, so no adjacency can form on it. Use it on every LAN that has no other router.'
    },
    {
      id: 'd26-cfg-default-originate', version: 1, type: 'config', day: 26, title: 'Share the default route', difficulty: 3,
      tags: ['ospf', 'default-route'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ALL, { R1: ['interface loopback 9', 'ip address 9.9.9.9 255.255.255.255', 'ip route 0.0.0.0 0.0.0.0 Loopback9'] }),
      task: 'R1 has a default route toward the "Internet" (Loopback9). Have R1 advertise it to its OSPF neighbours so R2 learns it.',
      hints: ['"default-information originate" in the OSPF process.'],
      checks: [{ rule: 'route.learned', device: 'R2', network: '0.0.0.0', mask: '0.0.0.0', via: '10.0.12.1' }],
      solution: { R1: config(['router ospf 1', 'default-information originate']) },
      explanation: 'The router with the static default becomes an ASBR and floods it as an external type 2 route. Other routers show it as O*E2 with a metric of 1.'
    },
    {
      id: 'd26-rec-ip-ospf', version: 1, type: 'recall', day: 26, title: 'Read the interface details', difficulty: 1,
      tags: ['ospf', 'show-commands', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ALL),
      task: 'On R1, show the full OSPF details of GigabitEthernet0/1: the network type, the cost, the timers and the neighbours.',
      hints: ['"show ip ospf interface <name>".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip ospf interface g0/1', label: 'R1 ran "show ip ospf interface g0/1"' }],
      solution: { R1: ['show ip ospf interface g0/1'] },
      explanation: 'This output shows the area, process ID, router ID, network type, cost, DR/BDR, timers and adjacent neighbours: everything that must agree between two neighbours.'
    }
  ];

  return { day: 26, title: 'OSPF cost and path control', challenges: CHALLENGES };
});
