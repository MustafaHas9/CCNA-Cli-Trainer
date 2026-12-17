// src/content/days/day24.js — Day 24 pack: OSPF basics (JITL Day 24). [P4-08]
CT.define('content/days/day24', [], function () {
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
  var CHALLENGES = [
    {
      id: 'd24-cfg-enable-ospf', version: 1, type: 'config', day: 24, title: 'Bring R1 into OSPF', difficulty: 2,
      tags: ['ospf', 'network-statement'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ['R2', 'R3']),
      task: 'R2 and R3 already run OSPF process 1 in area 0. Configure R1 the same way: router ID 1.1.1.1, and enable every interface with a 10.x.x.x address and its loopback in area 0.',
      hints: ['"router ospf 1" opens the process.', '"network <address> <wildcard-mask> area 0" turns OSPF on for matching interfaces.', 'The wildcard mask for 10.0.0.0/8 is 0.255.255.255; for a single address it is 0.0.0.0.'],
      checks: [{ rule: 'ospf.routerId', device: 'R1', id: '1.1.1.1' }, sees('R1', '2.2.2.2'), sees('R1', '3.3.3.3'),
        { rule: 'route.learned', device: 'R1', network: '2.2.2.2', mask: '255.255.255.255' },
        { rule: 'ping', from: 'R1', to: '3.3.3.3', expect: 'success', label: 'R1 can ping R3 (3.3.3.3)' }],
      solution: { R1: config(ospf('R1')) },
      explanation: 'A network statement enables OSPF on every interface whose address matches it, and advertises that interface\'s subnet. Neighbours then exchange routes and each router runs SPF.'
    },
    {
      id: 'd24-cfg-router-id', version: 1, type: 'config', day: 24, title: 'Choose the router ID', difficulty: 2,
      tags: ['ospf', 'router-id'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ['R2', 'R3'], { R1: ['router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0', 'network 11.11.11.11 0.0.0.0 area 0'] }, '11.11.11.11'),
      task: 'R1 picked its router ID from its highest loopback address. Set it explicitly to 1.1.1.1 instead.',
      hints: ['It is a command inside "router ospf 1".'],
      checks: [{ rule: 'ospf.routerId', device: 'R1', id: '1.1.1.1' }],
      solution: { R1: config(['router ospf 1', 'router-id 1.1.1.1']) },
      explanation: 'The router ID is the configured one, else the highest loopback IP, else the highest active interface IP. Setting it by hand keeps it stable.'
    },
    {
      id: 'd24-trb-hello-mismatch', version: 1, type: 'troubleshoot', day: 24, title: 'Hellos that do not match', difficulty: 3,
      tags: ['ospf', 'timers', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab('R2', ['R1', 'R2', 'R3'], { R2: ['interface g0/0', 'ip ospf hello-interval 5'] }),
      task: 'R1 and R2 are cabled together and both run OSPF, but they never become neighbours. Fix R2.',
      hints: ['Compare "show ip ospf interface" on both ends.', 'Hello and dead intervals must match.'],
      checks: [sees('R2', '1.1.1.1'), sees('R1', '2.2.2.2')],
      solution: { R2: config(['interface g0/0', 'no ip ospf hello-interval']) },
      explanation: 'Neighbours must agree on hello and dead intervals (and area, subnet and network type). Otherwise the hello packets are ignored.'
    },
    {
      id: 'd24-trb-area-mismatch', version: 1, type: 'troubleshoot', day: 24, title: 'Different areas', difficulty: 3,
      tags: ['ospf', 'area', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab('R3', ['R1', 'R2'], { R3: ['router ospf 1', 'router-id 3.3.3.3', 'network 10.0.0.0 0.255.255.255 area 1', 'network 3.3.3.3 0.0.0.0 area 1'] }),
      task: 'R3 has formed no adjacencies although R1 and R2 are fine. Everything should be in area 0. Fix R3.',
      hints: ['Look at "show ip protocols" on R3.', 'Replace the network statements; the old ones are still there.'],
      checks: [sees('R3', '1.1.1.1'), sees('R3', '2.2.2.2')],
      solution: { R3: config(['router ospf 1', 'no network 10.0.0.0 0.255.255.255 area 1', 'no network 3.3.3.3 0.0.0.0 area 1', 'network 10.0.0.0 0.255.255.255 area 0', 'network 3.3.3.3 0.0.0.0 area 0']) },
      explanation: 'Two routers on one link must be in the same area. A network statement that names the wrong area puts the interface in that area.'
    },
    {
      id: 'd24-trb-missing-network', version: 1, type: 'troubleshoot', day: 24, title: 'The interface that is not in OSPF', difficulty: 2,
      tags: ['ospf', 'network-statement', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab('R2', ['R1', 'R3'], { R2: ['router ospf 1', 'router-id 2.2.2.2', 'network 192.168.0.0 0.0.255.255 area 0', 'network 2.2.2.2 0.0.0.0 area 0'] }),
      task: 'R2 runs OSPF but has no neighbours. Its network statement does not cover its links. Fix it.',
      hints: ['"show ip ospf interface brief" lists the interfaces that run OSPF.'],
      checks: [sees('R2', '1.1.1.1'), sees('R2', '3.3.3.3')],
      solution: { R2: config(['router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0']) },
      explanation: 'An interface joins OSPF only if its address matches a network statement. Check the address and the wildcard mask.'
    },
    {
      id: 'd24-rec-neighbor', version: 1, type: 'recall', day: 24, title: 'Who are my neighbours?', difficulty: 1,
      tags: ['ospf', 'show-commands', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ['R1', 'R2', 'R3']),
      task: 'On R1, list the OSPF neighbours with their state.',
      hints: ['"show ip ospf ..."'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip ospf neighbor', label: 'R1 ran "show ip ospf neighbor"' }],
      solution: { R1: ['show ip ospf neighbor'] },
      explanation: 'FULL means the databases are synchronised. The role after the slash (DR, BDR, DROTHER) comes from the election on that segment.'
    },
    {
      id: 'd24-rec-route-ospf', version: 1, type: 'recall', day: 24, title: 'Only the OSPF routes', difficulty: 1,
      tags: ['ospf', 'show-commands', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ['R1', 'R2', 'R3']),
      task: 'On R1, show only the routes learned through OSPF.',
      hints: ['"show ip route" accepts a protocol name.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip route ospf', label: 'R1 ran "show ip route ospf"' }],
      solution: { R1: ['show ip route ospf'] },
      explanation: 'OSPF routes are marked O and show [110/cost], the administrative distance and the total path cost.'
    },
    {
      id: 'd24-rec-protocols', version: 1, type: 'recall', day: 24, title: 'What is OSPF doing here?', difficulty: 1,
      tags: ['ospf', 'show-commands', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab('R1', ['R1', 'R2', 'R3']),
      task: 'On R1, show the router ID, the networks being advertised and the OSPF neighbours as sources.',
      hints: ['It is a "show ip ..." command about routing protocols.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip protocols', label: 'R1 ran "show ip protocols"' }],
      solution: { R1: ['show ip protocols'] },
      explanation: '"show ip protocols" summarises each running routing protocol: router ID, network statements, passive interfaces and sources.'
    }
  ];

  return { day: 24, title: 'OSPF basics', challenges: CHALLENGES };
});
