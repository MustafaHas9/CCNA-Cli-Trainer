// src/content/days/day71.js - Day 71 pack: BGP basics (eBGP and iBGP). [P4-34]
CT.define('content/days/day71', [], function () {
  'use strict';
  // R1 (AS 65001) 10.0.12.0/30 R2 (AS 65002) 10.0.23.0/30 R3; loopback 0 is 192.168.N.1/24.
  var R1 = ['interface g0/1', 'ip address 10.0.12.1 255.255.255.252', 'no shutdown', 'interface loopback 0', 'ip address 192.168.1.1 255.255.255.0', 'exit'];
  var R2 = ['interface g0/0', 'ip address 10.0.12.2 255.255.255.252', 'no shutdown', 'interface g0/1', 'ip address 10.0.23.1 255.255.255.252', 'no shutdown', 'interface loopback 0', 'ip address 192.168.2.1 255.255.255.0', 'exit'];
  var R3 = ['interface g0/1', 'ip address 10.0.23.2 255.255.255.252', 'no shutdown', 'interface loopback 0', 'ip address 192.168.3.1 255.255.255.0', 'exit'];
  function lab(r1, r2, r3) {
    return { preset: 'ospf-triangle', devices: { R1: { config: ['hostname R1'].concat(R1, r1 || []) }, R2: { config: ['hostname R2'].concat(R2, r2 || []) }, R3: { config: ['hostname R3'].concat(R3, r3 || []) } }, start: { device: 'R1', mode: 'priv-exec' } };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }
  var R2_BGP = ['router bgp 65002', 'neighbor 10.0.12.1 remote-as 65001', 'neighbor 10.0.23.2 remote-as 65003', 'network 192.168.2.0', 'exit'];
  var R3_BGP = ['router bgp 65003', 'neighbor 10.0.23.1 remote-as 65002', 'network 192.168.3.0', 'exit'];

  var CHALLENGES = [
    {
      id: 'd71-cfg-ebgp', version: 1, type: 'config', day: 71, title: 'Configure an eBGP neighbour', difficulty: 2,
      tags: ['bgp', 'ebgp'], blueprint: ['v1.1:3.x'],
      lab: lab(null, R2_BGP, R3_BGP),
      task: 'R2 (AS 65002) is ready. On R1 start BGP for AS 65001, peer with R2 (10.0.12.2, AS 65002) and advertise the loopback network 192.168.1.0/24.',
      hints: ['router bgp 65001, then neighbor ... remote-as ... and network ...', 'A classful /24 (class C) needs no mask keyword.'],
      checks: [{ rule: 'bgp.neighbor', device: 'R1', neighbor: '10.0.12.2' }, { rule: 'route.learned', device: 'R1', network: '192.168.3.0', mask: '255.255.255.0', code: 'B' }, { rule: 'route.learned', device: 'R3', network: '192.168.1.0', mask: '255.255.255.0', code: 'B' }],
      solution: { R1: config(['router bgp 65001', 'neighbor 10.0.12.2 remote-as 65002', 'network 192.168.1.0']) },
      explanation: 'An eBGP session is a TCP connection between directly connected neighbours in different ASes. Routes learned through eBGP have administrative distance 20 and carry the AS path.'
    },
    {
      id: 'd71-trb-remote-as', version: 1, type: 'troubleshoot', day: 71, title: 'The session stays Active', difficulty: 2,
      tags: ['bgp', 'troubleshooting'], blueprint: ['v1.1:3.x'],
      lab: lab(['router bgp 65001', 'neighbor 10.0.12.2 remote-as 65002', 'network 192.168.1.0', 'exit'], R2_BGP, ['router bgp 65003', 'neighbor 10.0.23.1 remote-as 65009', 'network 192.168.3.0', 'exit']),
      task: 'R2 cannot bring up the session with R3 (10.0.23.2). Find and fix the mistake.',
      hints: ['"show ip bgp summary" on R2: the state column shows Active.', 'Compare the remote-as values on both sides.'],
      checks: [{ rule: 'bgp.neighbor', device: 'R2', neighbor: '10.0.23.2' }, { rule: 'route.learned', device: 'R1', network: '192.168.3.0', mask: '255.255.255.0', code: 'B' }],
      solution: { R3: ['enable'].concat(config(['router bgp 65003', 'neighbor 10.0.23.1 remote-as 65002'])) },
      explanation: 'A neighbour statement must name the AS the peer really belongs to; otherwise the OPEN message is rejected and the session never reaches Established.'
    },
    {
      id: 'd71-cfg-ibgp', version: 1, type: 'config', day: 71, title: 'iBGP with next-hop-self', difficulty: 3,
      tags: ['bgp', 'ibgp', 'next-hop'], blueprint: ['v1.1:3.x'],
      lab: lab(['router bgp 65001', 'neighbor 10.0.12.2 remote-as 65002', 'network 192.168.1.0', 'exit'], ['router bgp 65002', 'neighbor 10.0.12.1 remote-as 65001', 'neighbor 10.0.23.2 remote-as 65002', 'exit'], ['router bgp 65002', 'neighbor 10.0.23.1 remote-as 65002', 'exit']),
      task: 'R2 and R3 are iBGP peers in AS 65002. R3 hears 192.168.1.0/24 from R2 but cannot use it because the next hop (10.0.12.1) is not reachable from R3. Fix it on R2.',
      hints: ['An iBGP peer keeps the eBGP next hop unless told otherwise.', 'neighbor 10.0.23.2 next-hop-self on R2.'],
      checks: [has('R2', ' neighbor 10.0.23.2 next-hop-self', 'router bgp 65002'), { rule: 'route.learned', device: 'R3', network: '192.168.1.0', mask: '255.255.255.0', code: 'B' }],
      solution: { R2: ['enable'].concat(config(['router bgp 65002', 'neighbor 10.0.23.2 next-hop-self'])) },
      explanation: 'BGP does not change the next hop when passing a route to an iBGP peer. With next-hop-self the border router advertises itself, a next hop every internal router can reach.'
    },
    {
      id: 'd71-rec-summary', version: 1, type: 'recall', day: 71, title: 'Check the BGP sessions', difficulty: 1,
      tags: ['bgp', 'show', 'recall'], blueprint: ['v1.1:3.x'],
      lab: lab(['router bgp 65001', 'neighbor 10.0.12.2 remote-as 65002', 'network 192.168.1.0', 'exit'], R2_BGP, R3_BGP),
      task: 'Display the summary of the BGP neighbours on R1.',
      hints: ['"show ip bgp summary".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip bgp summary', label: 'R1 ran "show ip bgp summary"' }],
      solution: { R1: ['show ip bgp summary'] },
      explanation: 'The last column shows the number of prefixes received for an Established session, or the state (Idle, Active) for a session that is down.'
    }
  ];

  return { day: 71, title: 'BGP basics', challenges: CHALLENGES };
});