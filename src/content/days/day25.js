// src/content/days/day25.js — Day 25 pack: OSPF network types and the DR/BDR election (JITL Day 25). [P4-08]
CT.define('content/days/day25', [], function () {
  'use strict';

  // Three routers on one switch (192.168.1.1-3, router IDs 1.1.1.1-3.3.3.3), and a separate triangle for point-to-point links.
  function lan(start, extra) {
    var devices = {};
    [1, 2, 3].forEach(function (n) {
      var role = 'R' + n;
      devices[role] = { config: ['hostname ' + role, 'interface g0/0', 'ip address 192.168.1.' + n + ' 255.255.255.0', 'no shutdown',
        'router ospf 1', 'router-id ' + n + '.' + n + '.' + n + '.' + n, 'network 192.168.1.0 0.0.0.255 area 0'].concat((extra && extra[role]) || []) };
    });
    return { preset: 'ospf-lan', devices: devices, start: { device: start, mode: 'priv-exec' } };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  function link(start) {
    var devices = {};
    var rows = { R1: [['g0/1', '10.0.12.1']], R2: [['g0/0', '10.0.12.2']], R3: [] };
    ['R1', 'R2', 'R3'].forEach(function (role, i) {
      var lines = ['hostname ' + role];
      rows[role].forEach(function (p) { lines.push('interface ' + p[0], 'ip address ' + p[1] + ' 255.255.255.252', 'no shutdown'); });
      if (rows[role].length) lines.push('router ospf 1', 'router-id ' + (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '.' + (i + 1), 'network 10.0.0.0 0.255.255.255 area 0');
      devices[role] = { config: lines };
    });
    return { preset: 'ospf-triangle', devices: devices, start: { device: start, mode: 'priv-exec' } };
  }

  var CHALLENGES = [
    {
      id: 'd25-cfg-make-dr', version: 1, type: 'config', day: 25, title: 'Make R1 the DR', difficulty: 2,
      tags: ['ospf', 'dr-bdr', 'priority'], blueprint: ['v1.1:3.4'],
      lab: lan('R1'),
      task: 'R1, R2 and R3 share a LAN. R3 has the highest router ID, so it is the DR. Make R1 the DR by changing its OSPF priority on G0/0.',
      hints: ['The highest priority wins; the default is 1.', '"ip ospf priority <0-255>" on the interface.'],
      checks: [{ rule: 'ospf.state', device: 'R1', interface: 'g0/0', state: 'DR' }],
      solution: { R1: config(['interface g0/0', 'ip ospf priority 100']) },
      explanation: 'The DR is chosen by highest priority, then highest router ID. The election is not pre-emptive: on real routers a new DR is only chosen after the OSPF process or the interface is reset, so clear the process (or shut and re-enable the port) to apply a change.'
    },
    {
      id: 'd25-cfg-never-dr', version: 1, type: 'config', day: 25, title: 'Keep R3 out of the election', difficulty: 2,
      tags: ['ospf', 'dr-bdr', 'priority'], blueprint: ['v1.1:3.4'],
      lab: lan('R3'),
      task: 'R3 is a small router that should never become the DR or the BDR. Configure that on its LAN interface.',
      hints: ['A priority of 0 makes a router ineligible.'],
      checks: [{ rule: 'ospf.state', device: 'R3', interface: 'g0/0', state: 'DROTHER' }],
      solution: { R3: config(['interface g0/0', 'ip ospf priority 0']) },
      explanation: 'Priority 0 means "do not take part in the election". The router stays a DROTHER and forms full adjacencies only with the DR and BDR.'
    },
    {
      id: 'd25-cfg-p2p', version: 1, type: 'config', day: 25, title: 'No election on a point-to-point link', difficulty: 2,
      tags: ['ospf', 'network-type'], blueprint: ['v1.1:3.4'],
      lab: link('R1'),
      task: 'R1 G0/1 and R2 G0/0 are directly cabled. Set the OSPF network type to point-to-point on both ends so no DR is elected.',
      hints: ['Both ends must match.', '"ip ospf network point-to-point".'],
      checks: [{ rule: 'ospf.state', device: 'R1', interface: 'g0/1', state: 'P2P' }, { rule: 'ospf.state', device: 'R2', interface: 'g0/0', state: 'P2P' }],
      solution: { R1: config(['interface g0/1', 'ip ospf network point-to-point']), R2: ['enable'].concat(config(['interface g0/0', 'ip ospf network point-to-point'])) },
      explanation: 'Ethernet defaults to the broadcast network type, with a DR/BDR election. On a link with only two routers, point-to-point skips the election and the neighbours are simply FULL.'
    },
    {
      id: 'd25-rec-interface-brief', version: 1, type: 'recall', day: 25, title: 'Am I the DR?', difficulty: 1,
      tags: ['ospf', 'show-commands', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lan('R1'),
      task: 'On R1, show a one-line summary of each OSPF interface with its cost and its DR/BDR state.',
      hints: ['"show ip ospf interface ..." has a short form.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip ospf interface brief', label: 'R1 ran "show ip ospf interface brief"' }],
      solution: { R1: ['show ip ospf interface brief'] },
      explanation: 'The State column shows DR, BDR, DROTH (DROTHER), P2P or LOOP. Nbrs F/C is full neighbours over all neighbours.'
    }
  ];

  return { day: 25, title: 'OSPF network types and DR/BDR', challenges: CHALLENGES };
});
