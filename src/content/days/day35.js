// src/content/days/day35.js — Day 35 pack: extended access lists (JITL Day 35). [P4-09]
CT.define('content/days/day35', [], function () {
  'use strict';
  // R1 - R2 10.0.12.0/30, R1 - R3 10.0.13.0/30, R2 - R3 10.0.23.0/30; loopbacks 1.1.1.1, 2.2.2.2, 3.3.3.3; OSPF everywhere.
  var PORTS = {
    R1: [['g0/1', '10.0.12.1'], ['g0/2', '10.0.13.1']],
    R2: [['g0/0', '10.0.12.2'], ['g0/1', '10.0.23.1']],
    R3: [['g0/0', '10.0.13.2'], ['g0/1', '10.0.23.2']]
  };
  var LOOP = { R1: '1.1.1.1', R2: '2.2.2.2', R3: '3.3.3.3' };

  function base(role) {
    var lines = ['hostname ' + role, 'interface loopback 0', 'ip address ' + LOOP[role] + ' 255.255.255.255'];
    PORTS[role].forEach(function (p) { lines.push('interface ' + p[0], 'ip address ' + p[1] + ' 255.255.255.252', 'no shutdown'); });
    return lines.concat(['router ospf 1', 'router-id ' + LOOP[role], 'network 10.0.0.0 0.255.255.255 area 0', 'network ' + LOOP[role] + ' 0.0.0.0 area 0']);
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function as(role, start, lines) { return role === start ? config(lines) : ['enable'].concat(config(lines)); }

  function lab(start, extra) {
    var devices = {};
    ['R1', 'R2', 'R3'].forEach(function (role) { devices[role] = { config: base(role).concat((extra && extra[role]) || []) }; });
    return { preset: 'ospf-triangle', devices: devices, start: { device: start, mode: 'priv-exec' } };
  }

  function ping(from, to, expect, source) {
    var check = { rule: 'ping', from: from, to: to, expect: expect };
    if (source) check.source = source;
    return check;
  }

  function traffic(from, to, proto, port, expect, source) {
    var check = { rule: 'traffic', from: from, to: to, proto: proto, expect: expect };
    if (port) check.port = port;
    if (source) check.source = source;
    return check;
  }

  function show(device, command) { return { rule: 'command.executed', device: device, command: command, label: device + ' ran "' + command + '"' }; }
  // R3 hosts the "server" 3.3.3.3: only web traffic may reach it, from R1 (via G0/0) and R2 (via G0/1).
  var WEB_ONLY = [
    traffic('R1', '3.3.3.3', 'tcp', 80, 'permit'), traffic('R2', '3.3.3.3', 'tcp', 443, 'permit'),
    traffic('R1', '3.3.3.3', 'tcp', 22, 'deny'), traffic('R2', '3.3.3.3', 'tcp', 22, 'deny'), ping('R1', '2.2.2.2', 'success')
  ];
  var SERVER_HEAD = ['ip access-list extended SERVER', 'permit tcp any host 3.3.3.3 eq www', 'permit tcp any host 3.3.3.3 eq 443', 'deny ip any host 3.3.3.3', 'permit ip any any', 'exit'];

  function apply(ports) {
    var lines = [];
    ports.forEach(function (p) { lines.push('interface ' + p, 'ip access-group SERVER in'); });
    return lines;
  }

  var CHALLENGES = [
    {
      id: 'd35-cfg-icmp-near-source', version: 1, type: 'config', day: 35, title: 'Block one kind of traffic near the source', difficulty: 3,
      tags: ['acl', 'extended', 'icmp'], blueprint: ['v1.1:5.6'],
      lab: lab('R2', { R1: ['interface g0/2', 'ip ospf cost 100'] }),
      task: 'R1 reaches R3 through R2. R1\'s loopback (1.1.1.1) must not be able to ping 3.3.3.3, but every other kind of traffic, and every other destination, must keep working. On R2, create extended access list 101 that denies ICMP echo from host 1.1.1.1 to host 3.3.3.3 and permits everything else, and apply it inbound on GigabitEthernet0/0 (the link to R1).',
      hints: ['"access-list 101 deny icmp host 1.1.1.1 host 3.3.3.3 echo".', 'Finish with "access-list 101 permit ip any any".', 'Extended lists are placed close to the source so the traffic is dropped early.'],
      checks: [ping('R1', '3.3.3.3', 'fail', '1.1.1.1'), ping('R1', '2.2.2.2', 'success', '1.1.1.1'), traffic('R1', '3.3.3.3', 'tcp', 80, 'permit', '1.1.1.1'),
        { rule: 'running.contains', device: 'R2', under: 'interface GigabitEthernet0/0', line: 'ip access-group 101 in' }],
      solution: { R2: config(['access-list 101 deny icmp host 1.1.1.1 host 3.3.3.3 echo', 'access-list 101 permit ip any any', 'interface g0/0', 'ip access-group 101 in']) },
      explanation: 'Extended lists match protocol, source, destination and ports, so you can be precise and place them near the source without hurting other traffic.'
    },
    {
      id: 'd35-cfg-web-only', version: 1, type: 'config', day: 35, title: 'Only web traffic to the server', difficulty: 3,
      tags: ['acl', 'extended', 'tcp', 'named'], blueprint: ['v1.1:5.6'],
      lab: lab('R3'),
      task: 'R3\'s loopback, 3.3.3.3, stands for a server. Only HTTP (TCP 80) and HTTPS (TCP 443) may reach it; all other traffic to it is dropped, while traffic to any other address is unaffected. On R3 create the extended list SERVER that does this and apply it inbound on both GigabitEthernet0/0 and GigabitEthernet0/1.',
      hints: ['Permit the two TCP ports to host 3.3.3.3, then deny all other IP traffic to that host, then permit everything else.', '"eq www" or "eq 80" both work.', 'Traffic from R1 arrives on G0/0 and traffic from R2 arrives on G0/1.'],
      checks: WEB_ONLY,
      solution: { R3: config(SERVER_HEAD.concat(apply(['g0/0', 'g0/1']))) },
      explanation: 'Specific permits go first, then the deny for the protected host, then a permit for the rest. Without the last "permit ip any any" the implicit deny would block everything else.'
    },
    {
      id: 'd35-cfg-echo-only', version: 1, type: 'config', day: 35, title: 'Echo requests versus echo replies', difficulty: 3,
      tags: ['acl', 'extended', 'icmp', 'echo-reply'], blueprint: ['v1.1:5.6'],
      lab: lab('R2'),
      task: 'Nobody should be able to ping R2 (2.2.2.2) from R3, but R2 must still be able to ping R3 and R3 must still reach everything else. On R2, create extended list 102 that denies ICMP echo and permits everything else, and apply it inbound on GigabitEthernet0/1 (the link to R3).',
      hints: ['Deny only "echo", not "echo-reply": R2\'s own pings to R3 come back as echo replies on that same port.', '"access-list 102 deny icmp any any echo".'],
      checks: [ping('R3', '2.2.2.2', 'fail'), ping('R2', '3.3.3.3', 'success'), ping('R3', '1.1.1.1', 'success')],
      solution: { R2: config(['access-list 102 deny icmp any any echo', 'access-list 102 permit ip any any', 'interface g0/1', 'ip access-group 102 in']) },
      explanation: 'A ping is an echo request answered by an echo reply. Denying only the request stops others pinging you while your own pings, whose replies arrive on the same interface, still work.'
    },
    {
      id: 'd35-trb-port-typo', version: 1, type: 'troubleshoot', day: 35, title: 'The wrong port number', difficulty: 3,
      tags: ['acl', 'extended', 'tcp', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['ip access-list extended SERVER', 'permit tcp any host 3.3.3.3 eq 8080', 'permit tcp any host 3.3.3.3 eq 443', 'deny ip any host 3.3.3.3', 'permit ip any any', 'exit'].concat(apply(['g0/0', 'g0/1'])) }),
      task: 'Users cannot browse to the server at 3.3.3.3: HTTP is blocked while HTTPS works. Fix the list SERVER on R3.',
      hints: ['"show access-lists SERVER" shows the sequence numbers.', 'Delete the wrong entry with "no <sequence>" and add the right one with the same sequence number.'],
      checks: WEB_ONLY,
      solution: { R3: config(['ip access-list extended SERVER', 'no 10', '10 permit tcp any host 3.3.3.3 eq www']) },
      explanation: 'Check the port number against the service: HTTP is TCP 80 (www), HTTPS is TCP 443. Sequence numbers let you replace one line without touching the rest of the list.'
    },
    {
      id: 'd35-trb-missing-interface', version: 1, type: 'troubleshoot', day: 35, title: 'The list is on only one port', difficulty: 3,
      tags: ['acl', 'extended', 'access-group', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: SERVER_HEAD.concat(apply(['g0/1'])) }),
      task: 'The list SERVER on R3 is correct, but R1 can still open SSH (TCP 22) sessions to the server. Fix it.',
      hints: ['Where does traffic from R1 enter R3?', '"show ip interface" shows the lists on each interface.'],
      checks: WEB_ONLY,
      solution: { R3: config(apply(['g0/0'])) },
      explanation: 'An access list only filters the interface and direction it is applied to. Traffic arriving on another port never meets the list.'
    },
    {
      id: 'd35-trb-order', version: 1, type: 'troubleshoot', day: 35, title: 'The deny that comes too early', difficulty: 3,
      tags: ['acl', 'extended', 'sequence', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['ip access-list extended SERVER', 'deny ip any host 3.3.3.3', 'permit tcp any host 3.3.3.3 eq www', 'permit tcp any host 3.3.3.3 eq 443', 'permit ip any any', 'exit'].concat(apply(['g0/0', 'g0/1'])) }),
      task: 'Nobody can reach the server at all, not even over HTTP and HTTPS, because of the order of the entries in SERVER on R3. Fix the order without rebuilding the list.',
      hints: ['The deny at the top matches before the permits.', 'Move the deny: delete it and add it again with a higher sequence number, or add the permits above it with lower numbers.'],
      checks: WEB_ONLY,
      solution: { R3: config(['ip access-list extended SERVER', 'no 10', '35 deny ip any host 3.3.3.3']) },
      explanation: 'Put the most specific entries first. A broad deny placed above narrower permits hides them, because the first match wins.'
    },
    {
      id: 'd35-rec-show-counters', version: 1, type: 'recall', day: 35, title: 'Which entry matched?', difficulty: 1,
      tags: ['acl', 'show-commands', 'recall'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: SERVER_HEAD.concat(apply(['g0/0', 'g0/1'])) }),
      task: 'On R3, show the IP access lists with their match counters.',
      hints: ['"show ip access-lists".'],
      checks: [show('R3', 'show ip access-lists')],
      solution: { R3: ['show ip access-lists'] },
      explanation: 'Both "show access-lists" and "show ip access-lists" list the entries with their sequence numbers and match counters.'
    }
  ];

  return { day: 35, title: 'Extended access lists', challenges: CHALLENGES };
});
