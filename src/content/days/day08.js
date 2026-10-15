// src/content/days/day08.js — Day 8 pack: IPv4 addressing on router and switch interfaces (JITL Day 8). [P3-03]
CT.define('content/days/day08', [], function () {
  'use strict';

  var CHALLENGES = [
    {
      id: 'd08-cfg-r1-g00',
      version: 1,
      type: 'config',
      day: 8,
      title: 'Bring up R1 G0/0',
      difficulty: 1,
      tags: ['ip-address', 'shutdown', 'description'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: { R1: { config: ['hostname R1'] }, SW1: { config: ['hostname SW1'] } },
        start: { device: 'R1', mode: 'user-exec' }
      },
      task: 'Configure R1 G0/0 with 192.168.1.1/24, describe it as "## to SW1 ##", and enable it.',
      hints: [
        'Enter interface mode with "interface g0/0".',
        'Router interfaces are shut down by default.'
      ],
      checks: [
        { rule: 'interface.ip', device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0' },
        { rule: 'interface.description', device: 'R1', interface: 'g0/0', equals: '## to SW1 ##' },
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' }
      ],
      solution: {
        R1: ['enable', 'configure terminal', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0',
          'description ## to SW1 ##', 'no shutdown', 'end']
      },
      explanation: 'Router interfaces default to administratively down, so "no shutdown" is needed after the address. ' +
        'The interface only reaches up/up because the cable to SW1 is connected and SW1\'s port is enabled.'
    },
    {
      id: 'd08-trb-sw1-svi-shut',
      version: 1,
      type: 'troubleshoot',
      day: 8,
      title: 'R1 cannot reach the switch',
      difficulty: 2,
      tags: ['svi', 'shutdown', 'ping'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: {
          R1: { config: ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'] },
          SW1: { config: ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0'] }
        },
        start: { device: 'SW1', mode: 'user-exec' }
      },
      task: 'R1 is configured correctly and its link to SW1 is connected, but R1 cannot ping the switch at 192.168.1.2. ' +
        'Fix the problem on SW1 only.',
      hints: [
        'Look at the switch\'s management interface with "show ip interface brief".',
        'A new SVI starts administratively down.'
      ],
      checks: [
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'R1 can ping 192.168.1.2' },
        { rule: 'interface.ip', device: 'SW1', interface: 'vlan1', ip: '192.168.1.2', mask: '255.255.255.0', label: 'SW1 keeps its address' }
      ],
      solution: { SW1: ['enable', 'configure terminal', 'interface vlan 1', 'no shutdown', 'end'] },
      explanation: 'The switch\'s Vlan1 interface had its address but was still shut down, so it never answered. ' +
        '"show ip interface brief" shows it as administratively down; "no shutdown" fixes it.'
    },
    {
      id: 'd08-rec-show-ip-brief',
      version: 1,
      type: 'recall',
      day: 8,
      title: 'One line per interface',
      difficulty: 1,
      tags: ['show-commands', 'recall'],
      blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: { R1: { config: ['hostname R1'] }, SW1: { config: ['hostname SW1'] } },
        start: { device: 'R1', mode: 'priv-exec' }
      },
      task: 'Show a brief, one-line-per-interface summary of the IP address and status of every interface on R1.',
      hints: ['It is a "show ip ..." command, and the keyword you want means "short version".'],
      checks: [
        { rule: 'command.executed', device: 'R1', command: 'show ip interface brief', label: 'R1 ran "show ip interface brief"' }
      ],
      solution: { R1: ['show ip interface brief'] },
      explanation: '"show ip interface brief" lists every interface with its IP address, method, status and protocol on one line each. ' +
        'Any abbreviation that resolves to it ("sh ip int br") counts.'
    }
  ];

  return { day: 8, title: 'IPv4 addressing', challenges: CHALLENGES };
});
