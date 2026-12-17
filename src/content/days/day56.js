// src/content/days/day56.js — Day 56 pack: VTP (modes, domain, password, revision). [P4-18]
CT.define('content/days/day56', [], function () {
  'use strict';
  // SW1 — SW2 — SW3, all links trunks. Unless a challenge says otherwise SW1 is the server of domain LAB with VLANs 10 and 20.
  var TRUNKS = { SW1: ['interface g0/1', 'switchport mode trunk'], SW2: ['interface g0/1', 'switchport mode trunk', 'interface g0/2', 'switchport mode trunk'], SW3: ['interface g0/1', 'switchport mode trunk'] };
  var SERVER = ['vtp domain LAB', 'vlan 10', 'name SALES', 'vlan 20', 'name HR'];
  function sw(name, extra) { return { config: ['hostname ' + name].concat(TRUNKS[name], extra || []) }; }
  function lab(a, b, c, start) { return { preset: 'vtp-chain', devices: { SW1: sw('SW1', a), SW2: sw('SW2', b), SW3: sw('SW3', c) }, start: { device: start || 'SW1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function other(lines) { return ['enable'].concat(config(lines)); }
  function vlanOn(device, id, name) { return { rule: 'vlan.exists', device: device, id: id, name: name }; }

  var CHALLENGES = [
    {
      id: 'd56-cfg-server-client', version: 1, type: 'config', day: 56, title: 'A VTP server and two clients', difficulty: 2,
      tags: ['vtp', 'vlan'], blueprint: ['v1.1:2.1'],
      lab: lab(),
      task: 'The three switches are connected by trunks. Make SW1 the VTP server of domain LAB with VLAN 10 (SALES) and VLAN 20 (HR). Make SW2 and SW3 VTP clients so that they learn both VLANs.',
      hints: ['"vtp domain LAB" and "vtp mode server" on SW1.', 'Clients only need "vtp mode client"; a switch without a domain adopts the one it hears.', 'Create the VLANs on the server only.'],
      checks: [{ rule: 'vtp.mode', device: 'SW2', mode: 'client' }, { rule: 'vtp.mode', device: 'SW3', mode: 'client' }, { rule: 'vtp.domain', device: 'SW3', domain: 'LAB' }, vlanOn('SW3', 10, 'SALES'), vlanOn('SW2', 20, 'HR')],
      solution: { SW1: config(SERVER), SW2: other(['vtp mode client']), SW3: other(['vtp mode client']) },
      explanation: 'VTP copies the VLAN database from the server with the highest configuration revision to every switch in the same domain. Each VLAN change on a server raises the revision by one.'
    },
    {
      id: 'd56-cfg-transparent', version: 1, type: 'config', day: 56, title: 'Keep SW2 out of the VLAN database', difficulty: 3,
      tags: ['vtp', 'transparent'], blueprint: ['v1.1:2.1'],
      lab: lab(SERVER, ['vtp mode client'], ['vtp mode client']),
      task: 'SW2 needs a local VLAN 99 (LOCAL) that must not spread. Without breaking the link to SW3, make SW2 independent of the VTP database and create VLAN 99 there.',
      hints: ['Transparent mode lets you create VLANs locally and still relays advertisements.'],
      checks: [{ rule: 'vtp.mode', device: 'SW2', mode: 'transparent' }, vlanOn('SW2', 99, 'LOCAL'), vlanOn('SW3', 20, 'HR')],
      solution: { SW2: other(['vtp mode transparent', 'vlan 99', 'name LOCAL']) },
      explanation: 'A transparent switch ignores the advertisements for itself, relays them to its neighbours, keeps its own VLANs and never changes the revision number.'
    },
    {
      id: 'd56-trb-password', version: 1, type: 'troubleshoot', day: 56, title: 'SW2 never learns the VLANs', difficulty: 2,
      tags: ['vtp', 'password', 'troubleshooting'], blueprint: ['v1.1:2.1'],
      lab: lab(SERVER.concat(['vtp password cisco']), ['vtp mode client', 'vtp domain LAB'], ['vtp mode client']),
      task: 'SW1 is the VTP server, but SW2 does not have VLANs 10 and 20. Find out why and fix SW2.',
      hints: ['"show vtp status" shows revision 0 on SW2.', '"show vtp password" on SW1 shows the domain password.'],
      checks: [{ rule: 'vtp.password', device: 'SW2', password: 'cisco' }, vlanOn('SW2', 10, 'SALES'), vlanOn('SW2', 20, 'HR')],
      solution: { SW2: other(['vtp password cisco']) },
      explanation: 'The password is part of the MD5 digest; an advertisement whose digest does not verify is dropped silently.'
    },
    {
      id: 'd56-trb-domain', version: 1, type: 'troubleshoot', day: 56, title: 'A mistyped domain name', difficulty: 2,
      tags: ['vtp', 'domain', 'troubleshooting'], blueprint: ['v1.1:2.1'],
      lab: lab(SERVER, ['vtp mode client'], ['vtp mode client', 'vtp domain LAB1']),
      task: 'SW3 is a client but does not learn VLAN 10 or 20. Fix it.',
      hints: ['Compare the domain names with "show vtp status".'],
      checks: [{ rule: 'vtp.domain', device: 'SW3', domain: 'LAB' }, vlanOn('SW3', 10, 'SALES')],
      solution: { SW3: other(['vtp domain LAB']) },
      explanation: 'Domain names are case sensitive and must match exactly; advertisements from another domain are ignored.'
    },
    {
      id: 'd56-trb-create', version: 1, type: 'troubleshoot', day: 56, title: 'Creating a VLAN on a client', difficulty: 2,
      tags: ['vtp', 'client', 'troubleshooting'], blueprint: ['v1.1:2.1'],
      lab: lab(SERVER, ['vtp mode client'], ['vtp mode client'], 'SW3'),
      task: 'On SW3 "vlan 30" is refused. VLAN 30 (LAB) has to exist on all three switches. Do it without changing the VTP mode of any switch.',
      hints: ['Only a server may change the database.'],
      checks: [vlanOn('SW3', 30, 'LAB'), vlanOn('SW2', 30, 'LAB'), vlanOn('SW1', 30, 'LAB')],
      solution: { SW1: other(['vlan 30', 'name LAB']) },
      explanation: 'Clients cannot create, rename or delete VLANs. Make the change on the server and let VTP distribute it.'
    },
    {
      id: 'd56-rec-status', version: 1, type: 'recall', day: 56, title: 'Show the VTP status', difficulty: 1,
      tags: ['vtp', 'show', 'recall'], blueprint: ['v1.1:2.1'],
      lab: lab(SERVER, ['vtp mode client'], ['vtp mode client']),
      task: 'On SW1, display the VTP domain, mode and configuration revision.',
      hints: ['"show vtp status".'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'show vtp status', label: 'SW1 ran "show vtp status"' }],
      solution: { SW1: ['show vtp status'] },
      explanation: 'The status shows the operating mode, domain, revision, number of VLANs and the MD5 digest that identifies the database.'
    }
  ];

  return { day: 56, title: 'VTP', challenges: CHALLENGES };
});