// src/content/days/day62.js — Day 62 pack: layer 3 EtherChannel on multilayer switches. [P4-24]
CT.define('content/days/day62', [], function () {
  'use strict';
  // SW1 (10.0.0.1/30) and SW2 (10.0.0.2/30) are 3560s joined by Gi0/1 and Gi0/2.
  var MEMBERS = ['interface range g0/1 - 2', 'no switchport'];
  function chan(mode) { return MEMBERS.concat(['channel-group 1 mode ' + mode]); }
  function po(n) { return ['interface port-channel 1', 'ip address 10.0.0.' + n + ' 255.255.255.252', 'no shutdown']; }
  function lab(a, b) {
    return {
      preset: 'l3-channel',
      devices: { SW1: { config: ['hostname SW1'].concat(a || []) }, SW2: { config: ['hostname SW2'].concat(b || []) } },
      start: { device: 'SW1', mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function onSw2(lines) { return ['enable'].concat(config(lines)); }
  function has(device, line, under) { var c = { rule: 'running.contains', device: device, line: line }; if (under) c.under = under; return c; }
  var UP = { rule: 'etherchannel', device: 'SW1', group: 1, bundled: 2 };
  var PING = { rule: 'ping', from: 'SW1', to: '10.0.0.2', expect: 'success' };

  var CHALLENGES = [
    {
      id: 'd62-cfg-routed-lacp', version: 1, type: 'config', day: 62, title: 'A routed LACP Port-channel', difficulty: 3,
      tags: ['etherchannel', 'layer3', 'lacp'], blueprint: ['v1.1:2.4'],
      lab: lab(null, chan('passive').concat(['exit'], po(2))),
      task: 'SW2 is ready (routed Port-channel 1, 10.0.0.2/30, LACP passive). On SW1 bundle GigabitEthernet0/1 and 0/2 into routed Port-channel 1 with LACP (active) and give the channel 10.0.0.1/30.',
      hints: ['Both member ports need "no switchport" before "channel-group 1 mode active".', 'The IP address goes on interface Port-channel 1, which is created by the channel-group command.'],
      checks: [has('SW1', ' channel-group 1 mode active', 'interface GigabitEthernet0/1'), has('SW1', ' ip address 10.0.0.1 255.255.255.252', 'interface Port-channel1'), UP, PING],
      solution: { SW1: config(chan('active').concat(['exit'], po(1))) },
      explanation: 'A layer 3 EtherChannel is a Port-channel with "no switchport": the members are routed ports too, only the Port-channel gets the IP address, and at least one side must be LACP active.'
    },
    {
      id: 'd62-trb-mismatch', version: 1, type: 'troubleshoot', day: 62, title: 'The routed channel is stand-alone', difficulty: 3,
      tags: ['etherchannel', 'layer3', 'troubleshooting'], blueprint: ['v1.1:2.4'],
      lab: lab(chan('active').concat(['exit'], po(1)), chan('desirable').concat(['exit'], po(2))),
      task: 'The two switches share a routed Port-channel but the members are stand-alone and SW1 cannot ping 10.0.0.2. Fix SW2 and keep LACP on SW1.',
      hints: ['"show etherchannel summary" on both switches: compare the protocols.', 'LACP and PAgP never negotiate with each other.'],
      checks: [UP, PING, has('SW2', ' channel-group 1 mode passive', 'interface GigabitEthernet0/1')],
      solution: { SW2: onSw2(['interface range g0/1 - 2', 'channel-group 1 mode passive']) },
      explanation: 'Active/passive form an LACP channel; desirable is PAgP, so the ports stay stand-alone (I flag) and the routed Port-channel is down.'
    },
    {
      id: 'd62-cfg-ospf-channel', version: 1, type: 'config', day: 62, title: 'OSPF over the routed Port-channel', difficulty: 3,
      tags: ['etherchannel', 'layer3', 'ospf'], blueprint: ['v1.1:3.4'],
      lab: lab(chan('active').concat(['exit'], po(1), ['ip routing']), chan('active').concat(['exit'], po(2), ['ip routing', 'router ospf 1', 'router-id 2.2.2.2', 'network 10.0.0.0 0.0.0.3 area 0'])),
      task: 'Both switches already route. Start OSPF process 1 on SW1 with router ID 1.1.1.1 and advertise the channel network 10.0.0.0/30 in area 0.',
      hints: ['"network 10.0.0.0 0.0.0.3 area 0" under "router ospf 1".'],
      checks: [{ rule: 'ospf.neighbor', device: 'SW1', neighbor: '2.2.2.2' }, UP],
      solution: { SW1: config(['router ospf 1', 'router-id 1.1.1.1', 'network 10.0.0.0 0.0.0.3 area 0']) },
      explanation: 'OSPF treats the Port-channel as one interface whose bandwidth is the sum of the bundled members.'
    },
    {
      id: 'd62-rec-detail', version: 1, type: 'recall', day: 62, title: 'Show the EtherChannel details', difficulty: 1,
      tags: ['etherchannel', 'show', 'recall'], blueprint: ['v1.1:2.4'],
      lab: lab(chan('active').concat(['exit'], po(1)), chan('active').concat(['exit'], po(2))),
      task: 'On SW1, display the detailed EtherChannel information, including the group state (L2 or L3).',
      hints: ['"show etherchannel detail".'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show etherchannel detail', label: 'SW1 ran "show etherchannel detail"' }],
      solution: { SW1: ['show etherchannel detail'] },
      explanation: 'The detail view lists every group with its state (L2 or L3), protocol and member ports, and each Port-channel with its aggregator state.'
    }
  ];

  return { day: 62, title: 'Layer 3 EtherChannel', challenges: CHALLENGES };
});