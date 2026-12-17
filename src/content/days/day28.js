// src/content/days/day28.js — Day 28 pack: DHCP server, relay agent and client (JITL Day 28). [P4-11]
CT.define('content/days/day28', [], function () {
  'use strict';
  // R1 (client on g0/1) - R2 (relay, LAN 10.1.1.0/24 on g0/0, link 10.0.23.0/30 on g0/1) - R3 (DHCP server).
  var POOL = ['ip dhcp excluded-address 10.1.1.1 10.1.1.10', 'ip dhcp pool LAN', 'network 10.1.1.0 255.255.255.0', 'default-router 10.1.1.1', 'dns-server 8.8.8.8', 'lease 2'];
  function lab(start, opts) {
    opts = opts || {};
    var r2g0 = ['hostname R2', 'interface g0/0', 'ip address 10.1.1.1 255.255.255.0', 'no shutdown'];
    if (opts.helper) r2g0.push('ip helper-address 10.0.23.2');
    return {
      preset: 'ospf-triangle',
      devices: {
        R1: { config: ['hostname R1', 'interface g0/1', opts.client ? 'ip address dhcp' : 'no ip address', 'no shutdown'] },
        R2: { config: r2g0.concat(['interface g0/1', 'ip address 10.0.23.1 255.255.255.252', 'no shutdown']) },
        R3: { config: ['hostname R3', 'interface g0/1', 'ip address 10.0.23.2 255.255.255.252', 'no shutdown', 'ip route 10.1.1.0 255.255.255.0 10.0.23.1'].concat(opts.noPool ? [] : POOL) }
      },
      start: { device: start, mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function lease(address) { return { rule: 'interface.ip', device: 'R1', interface: 'GigabitEthernet0/1', ip: address, mask: '255.255.255.0' }; }
  function show(device, command) { return { rule: 'command.executed', device: device, command: command, label: device + ' ran "' + command + '"' }; }

  var CHALLENGES = [
    {
      id: 'd28-cfg-pool', version: 1, type: 'config', day: 28, title: 'Build a DHCP pool', difficulty: 2,
      tags: ['dhcp', 'server'], blueprint: ['v1.1:4.6'],
      lab: lab('R3', { noPool: true, helper: true, client: true }),
      task: 'R3 must hand out addresses on 10.1.1.0/24. Keep 10.1.1.1 to 10.1.1.10 out of the pool, create the pool LAN for that network with default router 10.1.1.1.',
      hints: ['"ip dhcp excluded-address" is a global command; the rest goes inside "ip dhcp pool LAN".'],
      checks: [{ rule: 'running.contains', device: 'R3', line: 'ip dhcp excluded-address 10.1.1.1 10.1.1.10' }, { rule: 'running.contains', device: 'R3', line: ' default-router 10.1.1.1' }, lease('10.1.1.11')],
      solution: { R3: config(['ip dhcp excluded-address 10.1.1.1 10.1.1.10', 'ip dhcp pool LAN', 'network 10.1.1.0 255.255.255.0', 'default-router 10.1.1.1']) },
      explanation: 'Excluded addresses are never leased, so the first lease is 10.1.1.11. The pool needs at least a network statement; default-router is handed to the client as its gateway.'
    },
    {
      id: 'd28-cfg-client', version: 1, type: 'config', day: 28, title: 'Make an interface a DHCP client', difficulty: 1,
      tags: ['dhcp', 'client'], blueprint: ['v1.1:4.6'],
      lab: lab('R1', { helper: true }),
      task: 'On R1, GigabitEthernet0/1 should get its address from DHCP and be enabled.',
      hints: ['"ip address dhcp" under the interface.'],
      checks: [lease('10.1.1.11')],
      solution: { R1: config(['interface g0/1', 'ip address dhcp', 'no shutdown']) },
      explanation: 'The router broadcasts a DHCP discover; the relay on R2 forwards it to the server, and the lease comes back as a normal address (shown with method DHCP).'
    },
    {
      id: 'd28-cfg-relay', version: 1, type: 'config', day: 28, title: 'Relay DHCP to a remote server', difficulty: 2,
      tags: ['dhcp', 'relay', 'helper-address'], blueprint: ['v1.1:4.6'],
      lab: lab('R2', { client: true }),
      task: 'The DHCP server is R3 (10.0.23.2), which is not on the clients\' LAN. On R2 make G0/0 forward DHCP requests to it.',
      hints: ['Under the client-facing interface: "ip helper-address <server>".'],
      checks: [{ rule: 'running.contains', device: 'R2', line: ' ip helper-address 10.0.23.2' }, lease('10.1.1.11')],
      solution: { R2: config(['interface g0/0', 'ip helper-address 10.0.23.2']) },
      explanation: 'DHCP discovers are broadcasts and routers do not forward broadcasts. The helper address makes the router turn them into unicasts toward the server.'
    },
    {
      id: 'd28-trb-no-helper', version: 1, type: 'troubleshoot', day: 28, title: 'The client never gets an address', difficulty: 2,
      tags: ['dhcp', 'troubleshooting'], blueprint: ['v1.1:4.6'],
      lab: lab('R2', { client: true }),
      task: 'R1 asks for an address but never gets one, although the server on R3 is configured correctly. Find and fix the problem.',
      hints: ['The server is on another network. What carries the request across the router?'],
      checks: [lease('10.1.1.11')],
      solution: { R2: config(['interface g0/0', 'ip helper-address 10.0.23.2']) },
      explanation: 'Without ip helper-address the router drops the broadcast, so the server never sees the request.'
    },
    {
      id: 'd28-rec-binding', version: 1, type: 'recall', day: 28, title: 'Show the DHCP leases', difficulty: 1,
      tags: ['dhcp', 'show', 'recall'], blueprint: ['v1.1:4.6'],
      lab: lab('R3', { helper: true, client: true }),
      task: 'On R3, display the current DHCP bindings.',
      hints: ['"show ip dhcp ..."'],
      checks: [show('R3', 'show ip dhcp binding')],
      solution: { R3: ['show ip dhcp binding'] },
      explanation: 'The binding table lists each leased address with the client identifier, lease expiry and type.'
    },
    {
      id: 'd28-rec-pool', version: 1, type: 'recall', day: 28, title: 'Show pool utilisation', difficulty: 1,
      tags: ['dhcp', 'show', 'recall'], blueprint: ['v1.1:4.6'],
      lab: lab('R3', { helper: true, client: true }),
      task: 'On R3, display statistics for the DHCP pool LAN.',
      hints: ['"show ip dhcp pool" with the pool name.'],
      checks: [show('R3', 'show ip dhcp pool LAN')],
      solution: { R3: ['show ip dhcp pool LAN'] },
      explanation: 'It shows total and leased addresses and the address range of the pool.'
    }
  ];

  return { day: 28, title: 'DHCP', challenges: CHALLENGES };
});