// src/content/days/day70.js - Day 70 pack: EIGRP (classic mode). [P4-33]
CT.define('content/days/day70', [], function () {
  'use strict';
  // R1-R2 10.0.12.0/30, R1-R3 10.0.13.0/30, R2-R3 10.0.23.0/30; loopback 0 is 192.168.N.1/24 on each router.
  function base(n) {
    var links = {
      1: ['interface g0/1', 'ip address 10.0.12.1 255.255.255.252', 'no shutdown', 'interface g0/2', 'ip address 10.0.13.1 255.255.255.252', 'no shutdown'],
      2: ['interface g0/0', 'ip address 10.0.12.2 255.255.255.252', 'no shutdown', 'interface g0/1', 'ip address 10.0.23.1 255.255.255.252', 'no shutdown'],
      3: ['interface g0/0', 'ip address 10.0.13.2 255.255.255.252', 'no shutdown', 'interface g0/1', 'ip address 10.0.23.2 255.255.255.252', 'no shutdown']
    }[n];
    return links.concat(['interface loopback 0', 'ip address 192.168.' + n + '.1 255.255.255.0', 'exit']);
  }
  function eigrp(n, as) { return ['router eigrp ' + as, 'network 10.0.0.0 0.255.255.255', 'network 192.168.' + n + '.0 0.0.0.255', 'exit']; }
  function lab(r1, r2, r3) {
    return { preset: 'ospf-triangle', devices: { R1: { config: ['hostname R1'].concat(base(1), r1 || []) }, R2: { config: ['hostname R2'].concat(base(2), r2 || []) }, R3: { config: ['hostname R3'].concat(base(3), r3 || []) } }, start: { device: 'R1', mode: 'priv-exec' } };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }

  var CHALLENGES = [
    {
      id: 'd70-cfg-eigrp', version: 1, type: 'config', day: 70, title: 'Bring up EIGRP on R1', difficulty: 2,
      tags: ['eigrp', 'routing'], blueprint: ['v1.1:3.x'],
      lab: lab(null, eigrp(2, 100), eigrp(3, 100)),
      task: 'R2 and R3 already run EIGRP AS 100. Configure R1 for AS 100: advertise 10.0.0.0/8 (wildcard 0.255.255.255) and its loopback network 192.168.1.0/24 so it learns the loopbacks of R2 and R3.',
      hints: ['router eigrp 100, then network statements with wildcard masks.'],
      checks: [{ rule: 'eigrp.neighbor', device: 'R1', neighbor: '10.0.12.2' }, { rule: 'eigrp.neighbor', device: 'R1', neighbor: '10.0.13.2' }, { rule: 'route.learned', device: 'R1', network: '192.168.2.0', mask: '255.255.255.0', code: 'D' }],
      solution: { R1: config(eigrp(1, 100).slice(0, 3)) },
      explanation: 'Adjacent routers in the same autonomous system exchange hellos on interfaces covered by a network statement; routes learned from EIGRP have administrative distance 90 and appear with the code D.'
    },
    {
      id: 'd70-trb-as', version: 1, type: 'troubleshoot', day: 70, title: 'R2 is in another AS', difficulty: 2,
      tags: ['eigrp', 'troubleshooting'], blueprint: ['v1.1:3.x'],
      lab: lab(eigrp(1, 100), eigrp(2, 200), eigrp(3, 100)),
      task: 'R1 has no EIGRP neighbour on the link to R2. Fix the problem on R2.',
      hints: ['"show ip protocols" shows the AS number of each router.', 'Neighbours must use the same AS number.'],
      checks: [{ rule: 'eigrp.neighbor', device: 'R1', neighbor: '10.0.12.2' }, { rule: 'eigrp.as', device: 'R2', as: 100 }],
      solution: { R2: ['enable'].concat(config(['no router eigrp 200'].concat(eigrp(2, 100).slice(0, 3)))) },
      explanation: 'The autonomous system number must match for an adjacency to form. Changing it means removing the process and creating the new one.'
    },
    {
      id: 'd70-cfg-passive', version: 1, type: 'config', day: 70, title: 'Passive loopback LAN', difficulty: 2,
      tags: ['eigrp', 'passive-interface'], blueprint: ['v1.1:3.x'],
      lab: lab(eigrp(1, 100), eigrp(2, 100), eigrp(3, 100)),
      task: 'Loopback0 on R1 stands for a LAN. Keep advertising it but stop EIGRP from sending hellos out of it with the passive-interface command.',
      hints: ['In router configuration mode: passive-interface loopback 0.'],
      checks: [has('R1', ' passive-interface Loopback0', 'router eigrp 100'), { rule: 'route.learned', device: 'R2', network: '192.168.1.0', mask: '255.255.255.0', code: 'D' }],
      solution: { R1: config(['router eigrp 100', 'passive-interface loopback 0']) },
      explanation: 'A passive interface still belongs to the network statements, so its prefix is advertised, but no hellos are sent and no neighbours can form on it.'
    },
    {
      id: 'd70-cfg-bandwidth', version: 1, type: 'config', day: 70, title: 'Steer the path with bandwidth', difficulty: 3,
      tags: ['eigrp', 'metric', 'bandwidth'], blueprint: ['v1.1:3.x'],
      lab: lab(eigrp(1, 100), eigrp(2, 100), eigrp(3, 100)),
      task: 'R1 reaches 192.168.2.0/24 directly through R2 (GigabitEthernet0/1). Set the bandwidth of that interface to 100 kbps so R1 prefers the path through R3.',
      hints: ['EIGRP uses the lowest bandwidth along the path.', 'bandwidth 100 on interface GigabitEthernet0/1 of R1.'],
      checks: [{ rule: 'route.learned', device: 'R1', network: '192.168.2.0', mask: '255.255.255.0', code: 'D', via: '10.0.13.2' }],
      solution: { R1: config(['interface g0/1', 'bandwidth 100']) },
      explanation: 'The composite metric is 256 x (10^7 / lowest bandwidth in kbps + total delay / 10). A very low configured bandwidth makes that hop expensive, so DUAL chooses another successor.'
    },
    {
      id: 'd70-rec-neighbors', version: 1, type: 'recall', day: 70, title: 'List the EIGRP neighbours', difficulty: 1,
      tags: ['eigrp', 'show', 'recall'], blueprint: ['v1.1:3.x'],
      lab: lab(eigrp(1, 100), eigrp(2, 100), eigrp(3, 100)),
      task: 'Display the EIGRP neighbour table on R1.',
      hints: ['"show ip eigrp neighbors".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip eigrp neighbors', label: 'R1 ran "show ip eigrp neighbors"' }],
      solution: { R1: ['show ip eigrp neighbors'] },
      explanation: 'The neighbour table shows each adjacent router, the interface, the hold timer and the uptime. "show ip eigrp topology" shows the successors and feasible successors.'
    }
  ];

  return { day: 70, title: 'EIGRP', challenges: CHALLENGES };
});