// src/content/days/day48.js — Day 48 pack: DHCP snooping and Dynamic ARP Inspection. [P4-13]
CT.define('content/days/day48', [], function () {
  'use strict';
  // R1 (DHCP server, G0/0 10.1.1.1/24) on SW1 Fa0/1, R2 (DHCP client) on Fa0/2, R3 on Fa0/3.
  var SERVER = ['hostname R1', 'interface g0/0', 'ip address 10.1.1.1 255.255.255.0', 'no shutdown', 'ip dhcp excluded-address 10.1.1.1 10.1.1.10', 'ip dhcp pool LAN', 'network 10.1.1.0 255.255.255.0', 'default-router 10.1.1.1'];
  var CLIENT = ['hostname R2', 'interface g0/0', 'ip address dhcp', 'no shutdown'];
  function lab(swLines) {
    return {
      preset: 'ospf-lan',
      devices: { R1: { config: SERVER }, R2: { config: CLIENT }, SW1: { config: ['hostname SW1'].concat(swLines || []) } },
      start: { device: 'SW1', mode: 'priv-exec' }
    };
  }
  var SNOOP = ['ip dhcp snooping vlan 1', 'no ip dhcp snooping information option', 'ip dhcp snooping'];
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(line) { return { rule: 'running.contains', device: 'SW1', line: line }; }
  function show(command) { return { rule: 'command.executed', device: 'SW1', command: command, label: 'SW1 ran "' + command + '"' }; }
  var lease = { rule: 'ping', from: 'R2', to: '10.1.1.1', expect: 'success' };

  var CHALLENGES = [
    {
      id: 'd48-cfg-snooping', version: 1, type: 'config', day: 48, title: 'Enable DHCP snooping', difficulty: 3,
      tags: ['dhcp-snooping'], blueprint: ['v1.1:5.7'],
      lab: lab(),
      task: 'On SW1 turn on DHCP snooping for VLAN 1 (and disable option 82 insertion, which the lab router does not accept). The DHCP server R1 is on FastEthernet0/1: that port must stay usable, so R2 on Fa0/2 still gets its address.',
      hints: ['"ip dhcp snooping vlan 1", "ip dhcp snooping", and the server-facing port must be trusted.', '"no ip dhcp snooping information option".'],
      checks: [has('ip dhcp snooping vlan 1'), has('ip dhcp snooping'), has(' ip dhcp snooping trust'), lease],
      solution: { SW1: config(SNOOP.concat(['interface fa0/1', 'ip dhcp snooping trust'])) },
      explanation: 'Snooping drops DHCP server messages (offers, acks) that arrive on untrusted ports, so ports toward real servers and uplinks must be trusted. Client ports stay untrusted.'
    },
    {
      id: 'd48-trb-untrusted-server', version: 1, type: 'troubleshoot', day: 48, title: 'Snooping blocks the real server', difficulty: 3,
      tags: ['dhcp-snooping', 'troubleshooting'], blueprint: ['v1.1:5.7'],
      lab: lab(SNOOP),
      task: 'Since DHCP snooping was enabled on SW1, R2 no longer gets an address from the server R1 (on Fa0/1). Fix SW1.',
      hints: ['Which port do the server\'s replies come in on? "show ip dhcp snooping" lists trust states.'],
      checks: [lease],
      solution: { SW1: config(['interface fa0/1', 'ip dhcp snooping trust']) },
      explanation: 'With snooping on, every port is untrusted by default, so the DHCP offer from the genuine server is dropped like one from a rogue server.'
    },
    {
      id: 'd48-cfg-dai', version: 1, type: 'config', day: 48, title: 'Add Dynamic ARP Inspection', difficulty: 3,
      tags: ['dai', 'arp'], blueprint: ['v1.1:5.7'],
      lab: lab(SNOOP.concat(['interface fa0/1', 'ip dhcp snooping trust'])),
      task: 'On SW1 enable Dynamic ARP Inspection for VLAN 1 and keep the server port trusted, so that R2 (a DHCP client, so it has a snooping binding) can still reach R1.',
      hints: ['"ip arp inspection vlan 1" and, under Fa0/1, "ip arp inspection trust".'],
      checks: [has('ip arp inspection vlan 1'), has(' ip arp inspection trust'), lease],
      solution: { SW1: config(['ip arp inspection vlan 1', 'interface fa0/1', 'ip arp inspection trust']) },
      explanation: 'DAI checks ARP packets on untrusted ports against the DHCP snooping binding table. Hosts with static addresses and no binding need an ARP ACL or a trusted port.'
    },
    {
      id: 'd48-rec-binding', version: 1, type: 'recall', day: 48, title: 'Show the snooping binding table', difficulty: 1,
      tags: ['dhcp-snooping', 'show', 'recall'], blueprint: ['v1.1:5.7'],
      lab: lab(SNOOP.concat(['interface fa0/1', 'ip dhcp snooping trust'])),
      task: 'On SW1, display the DHCP snooping binding table.',
      hints: ['"show ip dhcp snooping ..."'],
      checks: [show('show ip dhcp snooping binding')],
      solution: { SW1: ['show ip dhcp snooping binding'] },
      explanation: 'Each learned lease shows the client MAC, IP address, VLAN and the untrusted port it was learned on; DAI relies on this table.'
    }
  ];

  return { day: 48, title: 'DHCP snooping and DAI', challenges: CHALLENGES };
});