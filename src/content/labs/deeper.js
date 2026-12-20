// src/content/labs/deeper.js — labs for objectives that are mostly concepts, made concrete in the CLI.
CT.define('content/labs/deeper', [], function () {
  'use strict';

  var M24 = '255.255.255.0';

  function dev(name, model, x, y, caption) { return { name: name, model: 'cisco-' + model, x: x, y: y, caption: caption }; }
  function pc(name, x, y, caption) { return { name: name, model: 'pc', x: x, y: y, caption: caption }; }
  function iface(port, ip) { return ['interface ' + port, 'ip address ' + ip + ' ' + M24, 'no shutdown']; }
  function host(ip, gw) { return iface('g0/0', ip).concat(['exit', 'ip route 0.0.0.0 0.0.0.0 ' + gw]); }
  function conf(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function ping(from, to, label) { return { rule: 'ping', from: from, to: to, expect: 'success', label: label }; }
  function ran(device, command) { return { rule: 'command.executed', device: device, command: command }; }
  function has(device, line, under, label) { return { rule: 'running.contains', device: device, line: line, under: under, label: label || device + ': ' + line }; }

  var labHsrp = {
    id: 'hsrp', order: 20, group: 'deeper', title: 'First hop redundancy with HSRP', objectives: ['3.5'], level: 2, minutes: 10,
    scenario: 'PC1 has one default gateway, 10.0.0.254. Make R1 and R2 share that address so the gateway survives a failure.',
    start: 'R1', devices: [dev('R1', '2911', 280, 50, '.1'), dev('R2', '2911', 620, 50, '.2'), dev('SW1', '2960', 450, 160), pc('PC1', 450, 310, '.10 gw .254')],
    links: [['R1 GigabitEthernet0/0', 'SW1 GigabitEthernet0/1'], ['R2 GigabitEthernet0/0', 'SW1 GigabitEthernet0/2'], ['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0']],
    zones: [{ x: 600, y: 215, w: 220, h: 44, color: 'blue', label: 'LAN 10.0.0.0/24' }],
    setup: { R1: iface('g0/0', '10.0.0.1'), R2: iface('g0/0', '10.0.0.2'), PC1: host('10.0.0.10', '10.0.0.254') },
    tasks: [
      { text: 'Configure HSRP group 1 on both routers with virtual IP 10.0.0.254.', checks: [has('R1', 'standby 1 ip 10.0.0.254', 'interface GigabitEthernet0/0'), has('R2', 'standby 1 ip 10.0.0.254', 'interface GigabitEthernet0/0'), ping('PC1', '10.0.0.254', 'PC1 can ping the virtual gateway')] },
      { text: 'Make R1 the active router: priority 110, with preempt.', checks: [{ rule: 'hsrp.state', device: 'R1', interface: 'g0/0', group: 1, state: 'Active' }, { rule: 'hsrp.state', device: 'R2', interface: 'g0/0', group: 1, state: 'Standby' }, has('R1', 'standby 1 preempt', 'interface GigabitEthernet0/0')] },
      { text: 'Read the HSRP state on both routers.', checks: [ran('R1', 'show standby brief'), ran('R2', 'show standby brief')] },
      { text: 'Which address should the PCs use as their default gateway?', question: { choices: ['R1\'s real address', 'R2\'s real address', 'The virtual address', 'The switch'], answer: 2, explain: 'The virtual IP moves to whichever router is active.' } },
      { text: 'Without "preempt", what happens when R1 comes back after a failure?', question: { choices: ['It takes over again at once', 'R2 stays active', 'Both become active', 'HSRP stops'], answer: 1, explain: 'A higher priority alone does not take the role back.' } }
    ],
    solution: {
      R1: conf(['interface g0/0', 'standby 1 ip 10.0.0.254', 'standby 1 priority 110', 'standby 1 preempt']).concat(['show standby brief']),
      R2: conf(['interface g0/0', 'standby 1 ip 10.0.0.254']).concat(['show standby brief'])
    }
  };

  var labSwitching = {
    id: 'mac-arp', order: 21, group: 'deeper', title: 'Watch a switch learn MAC addresses', objectives: ['1.13'], level: 1, minutes: 8,
    scenario: 'Nothing needs configuring. Send traffic and watch the switch\'s MAC address table and the PC\'s ARP table fill in.',
    start: 'SW1', devices: [dev('SW1', '2960', 450, 80), pc('PC1', 250, 220, '10.0.0.11'), pc('PC2', 450, 220, '10.0.0.12'), pc('PC3', 650, 220, '10.0.0.13')],
    links: [['SW1 FastEthernet0/1', 'PC1 GigabitEthernet0/0'], ['SW1 FastEthernet0/2', 'PC2 GigabitEthernet0/0'], ['SW1 FastEthernet0/3', 'PC3 GigabitEthernet0/0']], zones: [],
    setup: { PC1: iface('g0/0', '10.0.0.11'), PC2: iface('g0/0', '10.0.0.12'), PC3: iface('g0/0', '10.0.0.13') },
    tasks: [
      { text: 'Look at SW1\'s MAC address table before sending anything.', checks: [ran('SW1', 'show mac address-table')] },
      { text: 'From PC1, ping PC2 and PC3, then look at PC1\'s ARP table.', checks: [ran('PC1', 'ping 10.0.0.12'), ran('PC1', 'show arp')], hint: 'On a Windows PC the ARP table is "arp -a".' },
      { text: 'A frame arrives for a MAC address the switch has not learned. What does it do?', question: { choices: ['Drops it', 'Floods it out all other ports in the VLAN', 'Sends it to the router', 'Sends it back'], answer: 1, explain: 'Unknown unicast is flooded.' } },
      { text: 'Which address does a switch learn from a frame?', question: { choices: ['Destination MAC', 'Source MAC', 'Source IP', 'Destination IP'], answer: 1, explain: 'The source MAC is recorded against the port it arrived on.' } },
      { text: 'What is the default MAC ageing time?', question: { choices: ['30 seconds', '60 seconds', '300 seconds', '4 hours'], answer: 2, explain: '300 seconds. Four hours is the default ARP timeout on Cisco devices.' } }
    ],
    solution: { SW1: ['show mac address-table'], PC1: ['ping 10.0.0.12', 'arp -a'] }
  };

  var labLogging = {
    id: 'syslog-snmp', order: 22, group: 'deeper', title: 'Syslog and SNMP', objectives: ['4.4', '4.5'], level: 1, minutes: 8,
    scenario: 'Send R1\'s logs to the monitoring server 10.0.0.100 and allow it to read R1 with SNMP.',
    start: 'R1', devices: [dev('R1', '2911', 300, 100, '10.0.0.1'), pc('NMS', 620, 100, '10.0.0.100')],
    links: [['R1 GigabitEthernet0/0', 'NMS GigabitEthernet0/0']], zones: [],
    setup: { R1: iface('g0/0', '10.0.0.1'), NMS: host('10.0.0.100', '10.0.0.1') },
    tasks: [
      { text: 'Send syslog messages of severity warning and worse to 10.0.0.100.', checks: [has('R1', 'logging host 10.0.0.100'), has('R1', 'logging trap warnings')] },
      { text: 'Also keep log messages in R1\'s memory buffer, then check the logging settings.', checks: [{ rule: 'running.matches', device: 'R1', pattern: 'logging buffered', label: 'Buffered logging is on' }, ran('R1', 'show logging')] },
      { text: 'Add a read-only SNMP community called MONITOR.', checks: [has('R1', 'snmp-server community MONITOR RO')] },
      { text: 'Which severity number is "warnings"?', question: { choices: ['2', '3', '4', '5'], answer: 2, explain: '0 emergencies, 1 alerts, 2 critical, 3 errors, 4 warnings, 5 notifications, 6 informational, 7 debugging.' } },
      { text: 'Which SNMP message does an agent send without being asked?', question: { choices: ['Get', 'Set', 'Trap', 'GetNext'], answer: 2, explain: 'A trap (or inform) is sent by the agent when something happens.' } }
    ],
    solution: { R1: conf(['logging host 10.0.0.100', 'logging trap warnings', 'logging buffered', 'snmp-server community MONITOR RO']).concat(['show logging']) }
  };

  return [labHsrp, labSwitching, labLogging];
});
