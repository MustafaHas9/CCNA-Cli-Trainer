// src/content/labs/exam-routing.js — Exam CLI labs: addressing, static routing and OSPF.
CT.define('content/labs/exam-routing', [], function () {
  'use strict';

  var M24 = '255.255.255.0';
  var M30 = '255.255.255.252';

  function dev(name, model, x, y, caption) { return { name: name, model: 'cisco-' + model, x: x, y: y, caption: caption }; }
  function pc(name, x, y, caption) { return { name: name, model: 'pc', x: x, y: y, caption: caption }; }
  function iface(port, ip, mask) { return ['interface ' + port, 'ip address ' + ip + ' ' + (mask || M24), 'no shutdown']; }
  function host(ip, gw, mask) { return iface('g0/0', ip, mask).concat(['exit', 'ip route 0.0.0.0 0.0.0.0 ' + gw]); }
  function conf(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function ping(from, to, label) { return { rule: 'ping', from: from, to: to, expect: 'success', label: label }; }
  function ran(device, command) { return { rule: 'command.executed', device: device, command: command }; }
  function has(device, line, under, label) { return { rule: 'running.contains', device: device, line: line, under: under, label: label || device + ': ' + line }; }
  function ip(device, port, addr, mask) { return { rule: 'interface.ip', device: device, interface: port, ip: addr, mask: mask || M24 }; }
  function route(device, network, mask, extra) { return Object.assign({ rule: 'route.static', device: device, network: network, mask: mask }, extra); }

  var labAddressing = {
    id: 'ipv4-ipv6', order: 7, group: 'exam', title: 'IPv4 subnetting and IPv6 addressing', objectives: ['1.6', '1.8'], level: 1, minutes: 10,
    scenario: 'R1 joins two LANs cut from 192.168.10.0/24. Give R1 the FIRST usable address in each subnet. The PCs are already addressed.',
    start: 'R1', devices: [pc('PC1', 180, 140, '.70/26'), dev('R1', '2911', 450, 140), pc('PC2', 720, 140, '.140/27')],
    links: [['R1 GigabitEthernet0/0', 'PC1 GigabitEthernet0/0'], ['R1 GigabitEthernet0/1', 'PC2 GigabitEthernet0/0']],
    zones: [{ x: 90, y: 40, w: 230, h: 175, color: 'green', label: '192.168.10.64/26' }, { x: 580, y: 40, w: 230, h: 175, color: 'yellow', label: '192.168.10.128/27' },
      { x: 115, y: 225, w: 180, h: 44, color: 'green', label: '2001:DB8:1:1::/64' }, { x: 605, y: 225, w: 180, h: 44, color: 'yellow', label: '2001:DB8:1:2::/64' }],
    setup: { PC1: host('192.168.10.70', '192.168.10.65', '255.255.255.192'), PC2: host('192.168.10.140', '192.168.10.129', '255.255.255.224') },
    tasks: [
      { text: 'Address R1 G0/0 and G0/1 with the first usable address of each subnet and enable both.', checks: [ip('R1', 'g0/0', '192.168.10.65', '255.255.255.192'), ip('R1', 'g0/1', '192.168.10.129', '255.255.255.224'), ping('PC1', '192.168.10.140', 'PC1 can ping PC2')], hint: 'A /26 has blocks of 64 and a /27 blocks of 32.' },
      { text: 'Enable IPv6 routing. Add 2001:DB8:1:1::1/64 on G0/0 and 2001:DB8:1:2::1/64 on G0/1.',
        checks: [has('R1', 'ipv6 unicast-routing'), has('R1', 'ipv6 address 2001:DB8:1:1::1/64', 'interface GigabitEthernet0/0', 'G0/0 has its IPv6 address'), has('R1', 'ipv6 address 2001:DB8:1:2::1/64', 'interface GigabitEthernet0/1', 'G0/1 has its IPv6 address')] },
      { text: 'Verify both address families.', checks: [ran('R1', 'show ip interface brief'), ran('R1', 'show ipv6 interface brief')] },
      { text: 'What is the broadcast address of 192.168.10.64/26?', question: { choices: ['192.168.10.95', '192.168.10.127', '192.168.10.128', '192.168.10.255'], answer: 1, explain: 'The block runs from .64 to .127.' } },
      { text: 'Which IPv6 address type starts with FE80?', question: { choices: ['Global unicast', 'Unique local', 'Link-local', 'Multicast'], answer: 2, explain: 'Global unicast is 2000::/3, unique local FC00::/7, multicast FF00::/8.' } }
    ],
    solution: { R1: conf(iface('g0/0', '192.168.10.65', '255.255.255.192').concat(iface('g0/1', '192.168.10.129', '255.255.255.224'),
      ['ipv6 unicast-routing', 'interface g0/0', 'ipv6 address 2001:DB8:1:1::1/64', 'interface g0/1', 'ipv6 address 2001:DB8:1:2::1/64'])).concat(['show ip interface brief', 'show ipv6 interface brief']) }
  };

  // R1 - R2 directly (primary) and through R3 (backup), a LAN behind R1 and R2.
  var TRIANGLE = [dev('R1', '2911', 250, 150), dev('R2', '2911', 650, 150), dev('R3', '2911', 450, 40), pc('PC1', 100, 250, '10.1.0.10/24'), pc('PC2', 800, 250, '10.2.0.10/24')];
  var TRI_LINKS = [['R1 GigabitEthernet0/1', 'R2 GigabitEthernet0/1'], ['R1 GigabitEthernet0/2', 'R3 GigabitEthernet0/0'], ['R2 GigabitEthernet0/2', 'R3 GigabitEthernet0/1'],
    ['R1 GigabitEthernet0/0', 'PC1 GigabitEthernet0/0'], ['R2 GigabitEthernet0/0', 'PC2 GigabitEthernet0/0']];
  var TRI_ZONES = [{ x: 350, y: 185, w: 200, h: 44, color: 'blue', label: 'R1-R2: 10.0.12.0/30' }, { x: 130, y: 40, w: 200, h: 44, color: 'purple', label: 'R1-R3: 10.0.13.0/30' }, { x: 570, y: 40, w: 200, h: 44, color: 'orange', label: 'R2-R3: 10.0.23.0/30' }];
  function triangleSetup(extra) {
    var s = {
      R1: iface('g0/0', '10.1.0.1').concat(iface('g0/1', '10.0.12.1', M30), iface('g0/2', '10.0.13.1', M30)),
      R2: iface('g0/0', '10.2.0.1').concat(iface('g0/1', '10.0.12.2', M30), iface('g0/2', '10.0.23.1', M30)),
      R3: iface('g0/0', '10.0.13.2', M30).concat(iface('g0/1', '10.0.23.2', M30)),
      PC1: host('10.1.0.10', '10.1.0.1'), PC2: host('10.2.0.10', '10.2.0.1')
    };
    Object.keys(extra || {}).forEach(function (k) { s[k] = s[k].concat(['exit'], extra[k]); });
    return s;
  }

  var labStatic = {
    id: 'static-routing', order: 8, group: 'exam', title: 'Static, default, host and floating routes', objectives: ['3.1', '3.2', '3.3'], level: 2, minutes: 10,
    scenario: 'Connect the two LANs. The direct R1-R2 link is preferred; the path through R3 is the backup. R1 uses G0/1 to R2 and G0/2 to R3.',
    start: 'R1', devices: TRIANGLE, links: TRI_LINKS, zones: TRI_ZONES, setup: triangleSetup(),
    tasks: [
      { text: 'Route 10.2.0.0/24 from R1, and 10.1.0.0/24 from R2, over the direct link.', checks: [route('R1', '10.2.0.0', M24, { nextHop: '10.0.12.2' }), route('R2', '10.1.0.0', M24, { nextHop: '10.0.12.1' }), ping('PC1', '10.2.0.10', 'PC1 can ping PC2')] },
      { text: 'Add floating backups through R3 on R1 and R2 with administrative distance 5.\nR3 needs routes to both LANs.', checks: [route('R1', '10.2.0.0', M24, { nextHop: '10.0.13.2', distance: 5 }), route('R2', '10.1.0.0', M24, { nextHop: '10.0.23.2', distance: 5 }), route('R3', '10.1.0.0', M24, { nextHop: '10.0.13.1' }), route('R3', '10.2.0.0', M24, { nextHop: '10.0.23.1' })] },
      { text: 'On R3, add a default route to R1.', checks: [route('R3', '0.0.0.0', '0.0.0.0', { nextHop: '10.0.13.1' })] },
      { text: 'On R3, add a host route to 10.2.0.10 only, via R2.', checks: [route('R3', '10.2.0.10', '255.255.255.255', { nextHop: '10.0.23.1' })] },
      { text: 'Check R1\'s routing table.', checks: [ran('R1', 'show ip route')] },
      { text: 'R3 has a /24 and a /32 that both match 10.2.0.10. Which is used?', question: { choices: ['The /24, it was added first', 'The /32, the longest prefix', 'Both, load balanced', 'The one with the lower next hop'], answer: 1, explain: 'Longest prefix match comes before administrative distance and metric.' } },
      { text: 'Why is the backup route missing from R1\'s routing table?', question: { choices: ['Its next hop is down', 'Its administrative distance is higher than the primary\'s', 'Static routes cannot be backups', 'It needs "ip routing"'], answer: 1, explain: 'Only the best distance is installed. The backup appears if the primary goes away.' } }
    ],
    solution: {
      R1: conf(['ip route 10.2.0.0 255.255.255.0 10.0.12.2', 'ip route 10.2.0.0 255.255.255.0 10.0.13.2 5']).concat(['show ip route']),
      R2: conf(['ip route 10.1.0.0 255.255.255.0 10.0.12.1', 'ip route 10.1.0.0 255.255.255.0 10.0.23.2 5']),
      R3: conf(['ip route 10.1.0.0 255.255.255.0 10.0.13.1', 'ip route 10.2.0.0 255.255.255.0 10.0.23.1', 'ip route 0.0.0.0 0.0.0.0 10.0.13.1', 'ip route 10.2.0.10 255.255.255.255 10.0.23.1'])
    }
  };

  function ospf(id, extra) { return ['router ospf 1', 'router-id ' + id, 'network 10.0.0.0 0.255.255.255 area 0'].concat(extra || []); }
  function sees(device, neighbor) { return { rule: 'ospf.neighbor', device: device, neighbor: neighbor, label: device + ' is FULL with ' + neighbor }; }

  var labOspf = {
    id: 'ospf-build', order: 9, group: 'exam', title: 'Build single-area OSPF', objectives: ['3.4'], level: 2, minutes: 10,
    scenario: 'Replace static routing with OSPF process 1, area 0, on all three routers. Router IDs are 1.1.1.1, 2.2.2.2 and 3.3.3.3.',
    start: 'R1', devices: TRIANGLE, links: TRI_LINKS, zones: TRI_ZONES, setup: triangleSetup(),
    tasks: [
      { text: 'Enable OSPF on every 10.x interface of R1, R2 and R3 with the router IDs above.', checks: [1, 2, 3].map(function (n) { return { rule: 'ospf.routerId', device: 'R' + n, id: n + '.' + n + '.' + n + '.' + n }; }).concat([sees('R1', '2.2.2.2'), sees('R1', '3.3.3.3'), sees('R2', '3.3.3.3'), ping('PC1', '10.2.0.10', 'PC1 can ping PC2')]) },
      { text: 'Stop hellos toward the PCs on R1 and R2 without removing the LANs from OSPF.', checks: [has('R1', 'passive-interface GigabitEthernet0/0', 'router ospf 1', 'R1 G0/0 is passive'), has('R2', 'passive-interface GigabitEthernet0/0', 'router ospf 1', 'R2 G0/0 is passive')] },
      { text: 'Make the R1-R2 link point-to-point so no DR is elected there.', checks: [{ rule: 'ospf.state', device: 'R1', interface: 'g0/1', state: 'P2P' }, { rule: 'ospf.state', device: 'R2', interface: 'g0/1', state: 'P2P' }] },
      { text: 'Verify neighbours and learned routes on R1.', checks: [ran('R1', 'show ip ospf neighbor'), ran('R1', 'show ip route')] },
      { text: 'What is the default administrative distance of OSPF?', question: { choices: ['90', '100', '110', '120'], answer: 2, explain: 'EIGRP is 90, OSPF 110, RIP 120.' } }
    ],
    solution: {
      R1: conf(ospf('1.1.1.1', ['passive-interface g0/0', 'interface g0/1', 'ip ospf network point-to-point'])).concat(['show ip ospf neighbor', 'show ip route']),
      R2: conf(ospf('2.2.2.2', ['passive-interface g0/0', 'interface g0/1', 'ip ospf network point-to-point'])),
      R3: conf(ospf('3.3.3.3'))
    }
  };

  var labOspfTrouble = {
    id: 'ospf-troubleshoot', order: 10, group: 'exam', title: 'Troubleshoot OSPF adjacencies', objectives: ['3.4'], level: 3, minutes: 10,
    scenario: 'OSPF was configured by someone in a hurry. Every router should be a neighbour of the other two, and the two PCs should reach each other. There are three faults.',
    start: 'R1', devices: TRIANGLE, links: TRI_LINKS, zones: TRI_ZONES,
    setup: triangleSetup({
      R1: ospf('1.1.1.1', ['passive-interface g0/2']),
      R2: ospf('2.2.2.2', ['interface g0/1', 'ip ospf hello-interval 5']),
      R3: ['router ospf 1', 'router-id 3.3.3.3', 'network 10.0.13.0 0.0.0.3 area 0', 'network 10.0.23.0 0.0.0.3 area 1']
    }),
    tasks: [
      { text: 'Restore the R1-R2 adjacency.', checks: [sees('R1', '2.2.2.2')], hint: 'Compare "show ip ospf interface g0/1" on both ends.' },
      { text: 'Restore the R1-R3 adjacency.', checks: [sees('R1', '3.3.3.3')], hint: '"show ip protocols" lists passive interfaces.' },
      { text: 'Restore the R2-R3 adjacency.', checks: [sees('R2', '3.3.3.3')], hint: 'Both ends of a link must be in the same area.' },
      { text: 'Confirm end-to-end connectivity.', checks: [ping('PC1', '10.2.0.10', 'PC1 can ping PC2')] },
      { text: 'Which of these does NOT have to match between OSPF neighbours?', question: { choices: ['Area ID', 'Hello and dead timers', 'Process ID', 'Subnet mask'], answer: 2, explain: 'The process ID is local to each router.' } }
    ],
    solution: {
      R2: conf(['interface g0/1', 'no ip ospf hello-interval']),
      R1: conf(['router ospf 1', 'no passive-interface g0/2']),
      R3: conf(['router ospf 1', 'no network 10.0.23.0 0.0.0.3 area 1', 'network 10.0.23.0 0.0.0.3 area 0'])
    }
  };

  return [labAddressing, labStatic, labOspf, labOspfTrouble];
});
