// src/content/days/day06.js — Day 6 pack: switch fundamentals - ping, MAC table, CDP (JITL Day 6). [P3-08]
CT.define('content/days/day06', [], function () {
  'use strict';

  var R1_UP = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown'];
  var SW1_UP = ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'no shutdown'];

  // R1 and SW1 cabled and addressed; `start` is the console that opens (privileged EXEC).
  function lab(startRole, r1, sw1) {
    return { preset: 'r1-sw1', devices: { R1: { config: r1 || R1_UP }, SW1: { config: sw1 || SW1_UP } }, start: { device: startRole, mode: 'priv-exec' } };
  }

  var CHALLENGES = [
    {
      id: 'd06-rec-ping-sw1', version: 1, type: 'recall', day: 6, title: 'Ping the switch from R1', difficulty: 1,
      tags: ['ping', 'connectivity', 'recall'], blueprint: ['v1.1:1.13'],
      lab: lab('R1'),
      task: 'R1 (192.168.1.1) and SW1 (192.168.1.2) share a subnet. Test connectivity from R1 to the switch with a ping.',
      hints: ['The command is the same on every Cisco device.', 'ping <address>'],
      checks: [
        { rule: 'command.executed', device: 'R1', command: 'ping 192.168.1.2', label: 'R1 ran a ping' },
        { rule: 'ping', from: 'R1', to: '192.168.1.2', expect: 'success', label: 'The switch answers' }
      ],
      solution: { R1: ['ping 192.168.1.2'] },
      explanation: 'The first echo of a ping to a new neighbour is usually lost (".!!!!") while ARP finds the neighbour\'s MAC address; the rest succeed.'
    },
    {
      id: 'd06-rec-ping-r1', version: 1, type: 'recall', day: 6, title: 'Ping the router from the switch', difficulty: 1,
      tags: ['ping', 'svi', 'recall'], blueprint: ['v1.1:1.13'],
      lab: lab('SW1'),
      task: 'From SW1, test connectivity to R1 at 192.168.1.1.',
      hints: ['A switch can ping using its management interface (Vlan1).'],
      checks: [
        { rule: 'command.executed', device: 'SW1', command: 'ping 192.168.1.1', label: 'SW1 ran a ping' },
        { rule: 'ping', from: 'SW1', to: '192.168.1.1', expect: 'success', label: 'The router answers' }
      ],
      solution: { SW1: ['ping 192.168.1.1'] },
      explanation: 'A Layer 2 switch has no IP address on its ports. It pings from the SVI (Vlan1) that holds its management address.'
    },
    {
      id: 'd06-rec-show-mac', version: 1, type: 'recall', day: 6, title: 'Read the MAC address table', difficulty: 1,
      tags: ['mac-table', 'show-commands', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1'),
      task: 'Display the MAC addresses SW1 has learned and the ports they were learned on.',
      hints: ['It is a "show mac ..." command.', 'The table has a hyphen-free name: "address-table".'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show mac address-table', label: 'SW1 ran "show mac address-table"' }],
      solution: { SW1: ['show mac address-table'] },
      explanation: 'The MAC address table maps each learned source MAC to the port it arrived on. DYNAMIC entries age out after 300 seconds.'
    },
    {
      id: 'd06-rec-clear-mac', version: 1, type: 'recall', day: 6, title: 'Clear the learned MAC addresses', difficulty: 2,
      tags: ['mac-table', 'clear', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1'),
      task: 'Remove every dynamically learned entry from SW1\'s MAC address table.',
      hints: ['The command starts with "clear mac".', 'Static entries survive; only "dynamic" ones are cleared.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'clear mac address-table dynamic', label: 'SW1 cleared the dynamic entries' }],
      solution: { SW1: ['clear mac address-table dynamic'] },
      explanation: '"clear mac address-table dynamic" empties the learned entries; the switch relearns them as frames arrive.'
    },
    {
      id: 'd06-rec-find-r1-mac', version: 1, type: 'recall', day: 6, title: 'Find the router through the switch', difficulty: 2,
      tags: ['mac-table', 'cdp', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('SW1'),
      task: 'Using only SW1, find out which port R1 is connected to and what R1\'s MAC address is: look at the MAC address table, ' +
        'and check which neighbour CDP reports on that port.',
      hints: ['One command lists learned MAC addresses with their ports.', 'Another lists directly connected Cisco devices.'],
      checks: [
        { rule: 'command.executed', device: 'SW1', command: 'show mac address-table', label: 'SW1 showed its MAC address table' },
        { rule: 'command.executed', device: 'SW1', command: 'show cdp neighbors', label: 'SW1 listed its CDP neighbors' }
      ],
      solution: { SW1: ['show mac address-table', 'show cdp neighbors'] },
      explanation: 'The MAC table gives the port and R1\'s G0/0 MAC; "show cdp neighbors" confirms the device on the other end of that port.'
    },
    {
      id: 'd06-rec-show-cdp', version: 1, type: 'recall', day: 6, title: 'Who is on the other end?', difficulty: 1,
      tags: ['cdp', 'show-commands', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab('R1'),
      task: 'List the Cisco devices directly connected to R1.',
      hints: ['Cisco Discovery Protocol.'],
      checks: [
        { rule: 'command.executed', device: 'R1', command: 'show cdp neighbors', label: 'R1 ran "show cdp neighbors"' },
        { rule: 'cdp.neighbor', device: 'R1', interface: 'g0/0', neighbor: 'SW1', label: 'R1 sees SW1 on G0/0' }
      ],
      solution: { R1: ['show cdp neighbors'] },
      explanation: '"show cdp neighbors" lists each directly connected Cisco device with the local port, the neighbour\'s port, platform and capability.'
    },
    {
      id: 'd06-trb-r1-port-shut', version: 1, type: 'troubleshoot', day: 6, title: 'The switch sees nothing from R1', difficulty: 2,
      tags: ['shutdown', 'cdp', 'mac-table'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0']),
      task: 'R1 is cabled to SW1\'s Fa0/1, but SW1 has no CDP neighbour and an empty MAC table. Find and fix the problem on R1.',
      hints: ['Check R1\'s interface status with "show ip interface brief".', 'Router interfaces start shut down.'],
      checks: [
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' },
        { rule: 'cdp.neighbor', device: 'SW1', interface: 'f0/1', neighbor: 'R1', label: 'SW1 sees R1 on Fa0/1' }
      ],
      solution: { R1: ['configure terminal', 'interface g0/0', 'no shutdown', 'end'] },
      explanation: 'R1\'s G0/0 was still administratively down, so the link never came up and nothing was learned. "no shutdown" brings it up.'
    },
    {
      id: 'd06-trb-cdp-off', version: 1, type: 'troubleshoot', day: 6, title: 'Link is up but CDP is silent', difficulty: 2,
      tags: ['cdp', 'show-commands'], blueprint: ['v1.1:2.1'],
      lab: lab('R1', ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown', 'no cdp enable']),
      task: 'The link between R1 and SW1 is up, yet "show cdp neighbors" on SW1 lists nothing. Fix the cause on R1 only.',
      hints: ['CDP can be turned off for a single interface.', 'cdp enable'],
      checks: [{ rule: 'cdp.neighbor', device: 'SW1', interface: 'f0/1', neighbor: 'R1', label: 'SW1 sees R1 on Fa0/1' }],
      solution: { R1: ['configure terminal', 'interface g0/0', 'cdp enable', 'end'] },
      explanation: '"no cdp enable" on an interface stops it sending and receiving CDP. The link works, but the neighbour is invisible until CDP is turned back on.'
    }
  ];

  return { day: 6, title: 'Switch fundamentals', challenges: CHALLENGES };
});
