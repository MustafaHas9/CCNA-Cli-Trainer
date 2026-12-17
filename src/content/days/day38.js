// src/content/days/day38.js — Day 38 pack: PAT (NAT overload) and verifying NAT (JITL Day 38). [P4-10]
CT.define('content/days/day38', [], function () {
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
      id: 'd38-cfg-pat-interface', version: 1, type: 'config', day: 38, title: 'PAT with the outside interface address', difficulty: 3,
      tags: ['nat', 'pat', 'overload'], blueprint: ['v1.1:4.1'],
      lab: lab('R2'),
      task: 'Many inside hosts must share R2\'s outside address. On R2, mark G0/0 inside and G0/1 outside, permit 10.0.0.0/8 with access list 1, and translate it to the address of GigabitEthernet0/1 with overload.',
      hints: ['"ip nat inside source list 1 interface g0/1 overload".'],
      checks: [internet('10.1.1.1'), internet(), { rule: 'running.contains', device: 'R2', line: 'ip nat inside source list 1 interface GigabitEthernet0/1 overload' }],
      solution: { R2: config(SIDES.concat([ACL, 'ip nat inside source list 1 interface g0/1 overload'])) },
      explanation: 'PAT (overload) lets many inside hosts share one address by telling their flows apart by port number (or, for ping, the ICMP identifier).'
    },
    {
      id: 'd38-cfg-pat-pool', version: 1, type: 'config', day: 38, title: 'PAT with a pool', difficulty: 3,
      tags: ['nat', 'pat', 'pool'], blueprint: ['v1.1:4.1'],
      lab: lab('R2'),
      task: 'On R2, mark G0/0 inside and G0/1 outside, create the pool PUBLIC with addresses 203.0.113.3 to 203.0.113.4 (netmask 255.255.255.248), permit 10.0.0.0/8 with access list 1, and translate through the pool with overload.',
      hints: ['The same command as for a plain pool, plus the keyword "overload".'],
      checks: [internet('10.1.1.1'), internet(), { rule: 'running.contains', device: 'R2', line: 'ip nat inside source list 1 pool PUBLIC overload' }],
      solution: { R2: config(SIDES.concat(['ip nat pool PUBLIC 203.0.113.3 203.0.113.4 netmask 255.255.255.248', ACL, 'ip nat inside source list 1 pool PUBLIC overload'])) },
      explanation: 'With overload a small pool can serve many hosts, because each pool address is shared by many flows.'
    },
    {
      id: 'd38-trb-no-overload', version: 1, type: 'troubleshoot', day: 38, title: 'The overload keyword is missing', difficulty: 3,
      tags: ['nat', 'pat', 'troubleshooting'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat(['ip nat pool PUBLIC 203.0.113.3 203.0.113.3 netmask 255.255.255.248', ACL, 'ip nat inside source list 1 pool PUBLIC'])),
      task: 'The pool PUBLIC on R2 has a single address, yet several inside hosts need to reach the Internet at the same time. Change the rule so that the hosts share that address.',
      hints: ['Re-enter the rule with "overload".'],
      checks: [{ rule: 'running.contains', device: 'R2', line: 'ip nat inside source list 1 pool PUBLIC overload' }, internet('10.1.1.1')],
      solution: { R2: config(['ip nat inside source list 1 pool PUBLIC overload']) },
      explanation: 'Without overload every inside host needs its own pool address, so a one-address pool serves one host. Overload turns it into PAT.'
    },
    {
      id: 'd38-trb-wrong-interface', version: 1, type: 'troubleshoot', day: 38, title: 'Overloading the wrong interface', difficulty: 3,
      tags: ['nat', 'pat', 'troubleshooting'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat([ACL, 'ip nat inside source list 1 interface g0/0 overload'])),
      task: 'Inside hosts are translated, but pings to 8.8.8.8 get no answer. The rule names the wrong interface for the global address. Fix it.',
      hints: ['The global address must belong to the outside interface.'],
      checks: [internet('10.1.1.1'), internet()],
      solution: { R2: config(['ip nat inside source list 1 interface g0/1 overload']) },
      explanation: 'The interface named in the rule supplies the inside global address, so it must be the one the outside network can route to.'
    },
    {
      id: 'd38-rec-statistics', version: 1, type: 'recall', day: 38, title: 'Verify NAT', difficulty: 1,
      tags: ['nat', 'show-commands', 'recall'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat([ACL, 'ip nat inside source list 1 interface g0/1 overload'])),
      task: 'On R2, show the NAT statistics: the inside and outside interfaces, hits and misses, and the configured mappings.',
      hints: ['"show ip nat ..."'],
      checks: [show('show ip nat statistics')],
      solution: { R2: ['show ip nat statistics'] },
      explanation: 'A hit is a packet that matched an existing translation, a miss one that needed a new translation to be created.'
    },
    {
      id: 'd38-rec-clear', version: 1, type: 'recall', day: 38, title: 'Clear the dynamic translations', difficulty: 1,
      tags: ['nat', 'clear', 'recall'], blueprint: ['v1.1:4.1'],
      lab: lab('R2', SIDES.concat([ACL, 'ip nat inside source list 1 interface g0/1 overload'])),
      task: 'On R2, remove all dynamic NAT translations.',
      hints: ['It is a "clear ip nat ..." command; the argument is an asterisk.'],
      checks: [show('clear ip nat translation *')],
      solution: { R2: ['clear ip nat translation *'] },
      explanation: 'Static mappings stay, but all dynamic entries disappear, so the next flow creates new ones.'
    }
  ];

  return { day: 38, title: 'PAT and verifying NAT', challenges: CHALLENGES };
});
