// src/content/days/day55.js — Day 55 pack: multi-area OSPF (ABRs, inter-area routes, summarisation, stub areas). [P4-17]
CT.define('content/days/day55', [], function () {
  'use strict';
  // R2 (area 1) -- R1 (ABR) -- R3 (area 0). R2 owns 172.16.2.1/32 and 172.16.3.1/32, R3 owns 192.168.3.1/32.
  function r1(areaLines, joined) {
    return { config: ['hostname R1', 'interface g0/1', 'ip address 10.1.12.1 255.255.255.0', 'no shutdown', 'interface g0/2', 'ip address 10.0.13.1 255.255.255.0', 'no shutdown'].concat(joined === false ? [] : ['router ospf 1', 'router-id 1.1.1.1', 'network 10.1.12.0 0.0.0.255 area 1', 'network 10.0.13.0 0.0.0.255 area 0'], areaLines || []) };
  }
  function r2(extra, area) {
    area = area === undefined ? 1 : area;
    return { config: ['hostname R2', 'interface g0/0', 'ip address 10.1.12.2 255.255.255.0', 'no shutdown', 'interface loopback 1', 'ip address 172.16.2.1 255.255.255.255', 'interface loopback 2', 'ip address 172.16.3.1 255.255.255.255',
      'router ospf 1', 'router-id 2.2.2.2', 'network 10.1.12.0 0.0.0.255 area ' + area, 'network 172.16.0.0 0.0.255.255 area 1'].concat(extra || []) };
  }
  function r3(extra) {
    return { config: ['hostname R3', 'interface g0/0', 'ip address 10.0.13.3 255.255.255.0', 'no shutdown', 'interface loopback 1', 'ip address 192.168.3.1 255.255.255.255',
      'router ospf 1', 'router-id 3.3.3.3', 'network 10.0.13.0 0.0.0.255 area 0', 'network 192.168.3.0 0.0.0.255 area 0'].concat(extra || []) };
  }
  function lab(a, b, c) { return { preset: 'ospf-triangle', devices: { R1: a, R2: b, R3: c }, start: { device: 'R1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onOther(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  function learned(device, network, mask, code) { return { rule: 'route.learned', device: device, network: network, mask: mask, code: code }; }

  var CHALLENGES = [
    {
      id: 'd55-cfg-abr', version: 1, type: 'config', day: 55, title: 'Turn R1 into an area border router', difficulty: 2,
      tags: ['ospf', 'abr', 'multi-area'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(null, false), r2(), r3()),
      task: 'R3 is in area 0 and R2 is in area 1. Configure R1 (router ID 1.1.1.1) as the ABR: GigabitEthernet0/1 (10.1.12.0/24) belongs to area 1 and GigabitEthernet0/2 (10.0.13.0/24) to area 0.',
      hints: ['"router ospf 1" then "network 10.1.12.0 0.0.0.255 area 1" and "network 10.0.13.0 0.0.0.255 area 0".'],
      checks: [{ rule: 'ospf.neighbor', device: 'R1', neighbor: '2.2.2.2' }, { rule: 'ospf.neighbor', device: 'R1', neighbor: '3.3.3.3' }, learned('R3', '172.16.2.1', '255.255.255.255', 'O IA'), learned('R2', '192.168.3.1', '255.255.255.255', 'O IA')],
      solution: { R1: config(['router ospf 1', 'router-id 1.1.1.1', 'network 10.1.12.0 0.0.0.255 area 1', 'network 10.0.13.0 0.0.0.255 area 0']) },
      explanation: 'A router with interfaces in area 0 and another area is an ABR. It keeps one database per area and summarises each area\'s prefixes into the others, which show up as "O IA" routes.'
    },
    {
      id: 'd55-cfg-range', version: 1, type: 'config', day: 55, title: 'Summarise area 1 at the ABR', difficulty: 3,
      tags: ['ospf', 'summarization', 'multi-area'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(), r2(), r3()),
      task: 'R3 sees the two loopbacks of R2 as separate /32 routes. Make R1 advertise 172.16.0.0/16 into area 0 instead.',
      hints: ['Summarisation is configured on the ABR under the OSPF process: "area 1 range ...".'],
      checks: [has('R1', ' area 1 range 172.16.0.0 255.255.0.0'), learned('R3', '172.16.0.0', '255.255.0.0', 'O IA')],
      solution: { R1: config(['router ospf 1', 'area 1 range 172.16.0.0 255.255.0.0']) },
      explanation: 'An area range replaces every intra-area prefix inside it with one summary; its cost is the highest member cost.'
    },
    {
      id: 'd55-cfg-stub', version: 1, type: 'config', day: 55, title: 'Make area 1 a stub area', difficulty: 3,
      tags: ['ospf', 'stub', 'multi-area'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(), r2(), r3(['default-information originate always'])),
      task: 'R3 injects an external default route. Make area 1 a stub area on both R1 and R2, so that R2 gets its default route from the ABR as an inter-area route.',
      hints: ['"area 1 stub" under router ospf 1 on both routers.', 'Both routers must agree on the stub flag or the adjacency drops.'],
      checks: [has('R1', ' area 1 stub'), has('R2', ' area 1 stub'), { rule: 'ospf.neighbor', device: 'R1', neighbor: '2.2.2.2' }, learned('R2', '0.0.0.0', '0.0.0.0', 'O IA')],
      solution: { R1: config(['router ospf 1', 'area 1 stub']), R2: onOther(['router ospf 1', 'area 1 stub']) },
      explanation: 'Stub areas do not receive external routes. The ABR injects a default route (O*IA) instead, and every router in the area must set the stub flag in its hellos.'
    },
    {
      id: 'd55-trb-area', version: 1, type: 'troubleshoot', day: 55, title: 'The area IDs do not match', difficulty: 2,
      tags: ['ospf', 'area', 'troubleshooting'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(), r2(null, 2), r3()),
      task: 'R1 and R2 never become neighbours. Fix R2.',
      hints: ['Compare the network statements: both ends of a link must be in the same area.'],
      checks: [{ rule: 'ospf.neighbor', device: 'R1', neighbor: '2.2.2.2' }, learned('R3', '172.16.2.1', '255.255.255.255', 'O IA')],
      solution: { R2: onOther(['router ospf 1', 'no network 10.1.12.0 0.0.0.255 area 2', 'network 10.1.12.0 0.0.0.255 area 1']) },
      explanation: 'The area ID is carried in hellos; neighbours on a link must agree on it.'
    },
    {
      id: 'd55-rec-borders', version: 1, type: 'recall', day: 55, title: 'List the border routers', difficulty: 1,
      tags: ['ospf', 'show', 'recall'], blueprint: ['v1.1:3.4'],
      lab: lab(r1(), r2(), r3()),
      task: 'On R3, display the ABRs and ASBRs it knows about.',
      hints: ['"show ip ospf border-routers".'],
      checks: [{ rule: 'command.executed', device: 'R3', command: 'show ip ospf border-routers', label: 'R3 ran "show ip ospf border-routers"' }],
      solution: { R3: ['enable', 'show ip ospf border-routers'] },
      explanation: 'The internal routing table lists border routers with their cost, next hop and role (ABR, ASBR).'
    }
  ];

  return { day: 55, title: 'Multi-area OSPF', challenges: CHALLENGES };
});