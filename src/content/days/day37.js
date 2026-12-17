// src/content/days/day37.js — Day 37 pack: static and dynamic (pool) NAT (JITL Day 37). [P4-10]
CT.define('content/days/day37', [], function () {
  'use strict';
  // R1 (inside host: 10.1.1.1 on a loopback, link 10.0.12.0/30) - R2 (NAT router) - R3 (the Internet: 8.8.8.8, link 203.0.113.0/29).
  function lab(start, natLines) {
    var r2 = ['hostname R2', 'interface g0/0', 'ip address 10.0.12.2 255.255.255.252', 'no shutdown', 'interface g0/1', 'ip address 203.0.113.1 255.255.255.248', 'no shutdown',
      'ip route 10.1.1.1 255.255.255.255 10.0.12.1', 'ip route 10.0.12.0 255.255.255.252 10.0.12.1', 'ip route 8.8.8.8 255.255.255.255 203.0.113.2'].concat(natLines || []);
    return {
      preset: 'ospf-triangle',
      devices: {
        R1: { config: ['hostname R1', 'interface loopback 0', 'ip address 10.1.1.1 255.255.255.255', 'interface g0/1', 'ip address 10.0.12.1 255.255.255.252', 'no shutdown', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2'] },
        R2: { config: r2 },
        R3: { config: ['hostname R3', 'interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'interface g0/1', 'ip address 203.0.113.2 255.255.255.248', 'no shutdown'] }
      },
      start: { device: start, mode: 'priv-exec' }
    };
  }

  var SIDES = ['interface g0/0', 'ip nat inside', 'interface g0/1', 'ip nat outside'];
  var ACL = 'access-list 1 permit 10.0.0.0 0.255.255.255';

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function internet(source) { var c = { rule: 'ping', from: 'R1', to: '8.8.8.8', expect: 'success' }; if (source) c.source = source; return c; }
  function show(command) { return { rule: 'command.executed', device: 'R2', command: command, label: 'R2 ran "' + command + '"' }; }
  var CHALLENGES = [
    {
      id: 'd37-cfg-static-nat', version: 1, type: 'config', day: 37, title: 'Give an inside host a public address', difficulty: 3,
      tags: ['nat', 'static'], blueprint: ['v1.1:4.1'],
      lab: lab('R2'),
      task: 'R1 (10.1.1.1) sits behind R2 and has no route on the Internet side, so R3 (8.8.8.8) cannot answer it. On R2, mark G0/0 as the inside interface and G0/1 as the outside one, and map the inside local address 10.1.1.1 statically to the inside global address 203.0.113.4.',
      hints: ['"ip nat inside" and "ip nat outside" go on the interfaces.', '"ip nat inside source static <inside local> <inside global>".'],
      checks: [internet('10.1.1.1'), { rule: 'running.contains', device: 'R2', line: 'ip nat inside source static 10.1.1.1 203.0.113.4' }],
      solution: { R2: config(SIDES.concat(['ip nat inside source static 10.1.1.1 203.0.113.4'])) },
      explanation: 'Static NAT maps one inside local address to one inside global address, in both directions. The outside never sees the private address, and it can reach the host through the global one.'
    },
    {
      id: 'd37-cfg-pool-nat', version: 1, type: 'config', day: 37, title: 'Dynamic NAT with a pool', difficulty: 3,
      tags: ['nat', 'dynamic', 'pool'], blueprint: ['v1.1:4.1'],
      lab: lab('R2'),
      task: 'On R2, mark G0/0 inside and G0/1 outside. Hosts in 10.0.0.0/8 must be translated to an address from the pool PUBLIC, 203.0.113.3 to 203.0.113.5 (mask 255.255.255.248). Permit the hosts with access list 1.',
      hints: ['"ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248".', '"access-list 1 permit 10.0.0.0 0.255.255.255" says which inside addresses may be translated.', '"ip nat inside source list 1 pool PUBLIC".'],
      checks: [internet('10.1.1.1'), internet(), { rule: 'running.contains', device: 'R2', line: 'ip nat inside source list 1 pool PUBLIC' }],
      solution: { R2: config(SIDES.concat(['ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248', ACL, 'ip nat inside source list 1 pool PUBLIC'])) },
      explanation: 'Dynamic NAT gives each inside host the next free address of the pool for as long as it is active. The access list selects which inside hosts are eligible; the pool is the set of inside global addresses.'
    },
    {
      id: 'd37-trb-swapped-sides', version: 1, type: 'troubleshoot', day: 37, title: 'Inside and outside the wrong way round', difficulty: 3,
      tags: ['nat', 'inside-outside', 'troubleshooting'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', ['interface g0/0', 'ip nat outside', 'interface g0/1', 'ip nat inside', 'ip nat inside source static 10.1.1.1 203.0.113.4']),
      task: 'The static NAT entry on R2 looks right, but pings from 10.1.1.1 to 8.8.8.8 still fail. Fix R2.',
      hints: ['Check "show running-config" on the interfaces.', 'Which interface faces the private network?'],
      checks: [internet('10.1.1.1')],
      solution: { R2: config(SIDES) },
      explanation: 'Translation only happens when a packet crosses from an inside interface to an outside one. With the roles swapped the router never rewrites the private source address.'
    },
    {
      id: 'd37-trb-acl-mismatch', version: 1, type: 'troubleshoot', day: 37, title: 'The ACL that does not select the host', difficulty: 3,
      tags: ['nat', 'access-list', 'troubleshooting'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat(['ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248', 'access-list 1 permit 192.168.0.0 0.0.255.255', 'ip nat inside source list 1 pool PUBLIC'])),
      task: 'Hosts of the 10.0.0.0/8 network should be translated through the pool PUBLIC, but pings to 8.8.8.8 fail. Fix R2.',
      hints: ['"show access-lists" shows which addresses list 1 permits.'],
      checks: [internet('10.1.1.1'), internet()],
      solution: { R2: config(['no access-list 1', ACL]) },
      explanation: 'In NAT the access list does not filter traffic: it only selects the inside local addresses that get translated. A source it does not permit passes through untranslated, and the Internet cannot reply to a private address.'
    },
    {
      id: 'd37-trb-global-not-routed', version: 1, type: 'troubleshoot', day: 37, title: 'A global address the outside cannot route', difficulty: 3,
      tags: ['nat', 'static', 'troubleshooting'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat(['ip nat inside source static 10.1.1.1 198.51.100.4'])),
      task: 'The outside router R3 only knows the 203.0.113.0/29 network on its link to R2. The static mapping of 10.1.1.1 uses a global address R3 cannot reach, so replies are lost. Map 10.1.1.1 to 203.0.113.4 instead.',
      hints: ['Remove the old mapping first, then add the new one.'],
      checks: [internet('10.1.1.1'), { rule: 'running.contains', device: 'R2', line: 'ip nat inside source static 10.1.1.1 203.0.113.4' }],
      solution: { R2: config(['no ip nat inside source static 10.1.1.1 198.51.100.4', 'ip nat inside source static 10.1.1.1 203.0.113.4']) },
      explanation: 'The inside global address must be routable from the outside: either it belongs to the outside subnet or the outside router has a route to it.'
    },
    {
      id: 'd37-rec-translations', version: 1, type: 'recall', day: 37, title: 'List the translations', difficulty: 1,
      tags: ['nat', 'show-commands', 'recall'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat(['ip nat inside source static 10.1.1.1 203.0.113.4'])),
      task: 'On R2, show the NAT translation table.',
      hints: ['"show ip nat ..."'],
      checks: [show('show ip nat translations')],
      solution: { R2: ['show ip nat translations'] },
      explanation: 'Inside global is the address the outside sees, inside local the real one. A "---" row is a static or dynamic mapping; rows with a protocol are active flows.'
    }
  ];

  return { day: 37, title: 'Static and dynamic NAT', challenges: CHALLENGES };
});
