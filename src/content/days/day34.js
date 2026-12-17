// src/content/days/day34.js — Day 34 pack: standard access lists (JITL Day 34). [P4-09]
CT.define('content/days/day34', [], function () {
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
  // Traffic from R1's loopback (1.1.1.1) to R3's loopback must be dropped; everyone else still gets through.
  var BLOCK_R1 = [ping('R1', '3.3.3.3', 'fail', '1.1.1.1'), ping('R1', '3.3.3.3', 'success'), ping('R2', '3.3.3.3', 'success', '2.2.2.2')];

  var CHALLENGES = [
    {
      id: 'd34-cfg-std-numbered', version: 1, type: 'config', day: 34, title: 'Block one source with a standard ACL', difficulty: 2,
      tags: ['acl', 'standard', 'access-group'], blueprint: ['v1.1:5.6'],
      lab: lab('R3'),
      task: 'Nobody should be able to reach R3 from R1\'s loopback address, 1.1.1.1, but all other traffic must still arrive. On R3, create standard access list 10 that denies that host and permits everything else, then apply it inbound on GigabitEthernet0/0 (the link to R1).',
      hints: ['"access-list 10 deny host 1.1.1.1" and then "access-list 10 permit any".', 'A standard list only looks at the source address, so put it close to the destination.', '"ip access-group 10 in" under the interface.'],
      checks: BLOCK_R1.concat([{ rule: 'running.contains', device: 'R3', under: 'interface GigabitEthernet0/0', line: 'ip access-group 10 in' }]),
      solution: { R3: config(['access-list 10 deny host 1.1.1.1', 'access-list 10 permit any', 'interface g0/0', 'ip access-group 10 in']) },
      explanation: 'Access lists are read top to bottom and the first match wins. Every list ends with an invisible "deny any", so a list that only denies blocks everything: finish with a permit. Standard lists match the source only, so apply them as close to the destination as you can.'
    },
    {
      id: 'd34-cfg-std-named', version: 1, type: 'config', day: 34, title: 'The same filter as a named list', difficulty: 2,
      tags: ['acl', 'standard', 'named'], blueprint: ['v1.1:5.6'],
      lab: lab('R3'),
      task: 'Do the same with a named list. On R3 create the standard access list NO-R1 that denies host 1.1.1.1 and permits everything else, and apply it inbound on GigabitEthernet0/0.',
      hints: ['"ip access-list standard NO-R1" enters the list.', 'Inside it the entries are just "deny host ..." and "permit any".'],
      checks: BLOCK_R1.concat([{ rule: 'running.contains', device: 'R3', under: 'interface GigabitEthernet0/0', line: 'ip access-group NO-R1 in' }]),
      solution: { R3: config(['ip access-list standard NO-R1', 'deny host 1.1.1.1', 'permit any', 'exit', 'interface g0/0', 'ip access-group NO-R1 in']) },
      explanation: 'Named lists behave exactly like numbered ones, but each entry has a sequence number, so you can insert or delete a single line later without retyping the list.'
    },
    {
      id: 'd34-cfg-std-wildcard', version: 1, type: 'config', day: 34, title: 'Block a whole subnet with a wildcard mask', difficulty: 3,
      tags: ['acl', 'standard', 'wildcard'], blueprint: ['v1.1:5.6'],
      lab: lab('R3'),
      task: 'Traffic with a source address in the 10.0.12.0/30 link between R1 and R2 must not reach R3. Create standard access list 20 on R3 that denies that subnet (use a wildcard mask) and permits everything else, and apply it inbound on both GigabitEthernet0/0 and GigabitEthernet0/1.',
      hints: ['The wildcard mask is the inverse of the subnet mask: /30 is 255.255.255.252, so the wildcard is 0.0.0.3.', 'Apply the list to each interface where such traffic could arrive.'],
      checks: [ping('R2', '3.3.3.3', 'fail', '10.0.12.2'), ping('R2', '3.3.3.3', 'success'), ping('R1', '3.3.3.3', 'success')],
      solution: { R3: config(['access-list 20 deny 10.0.12.0 0.0.0.3', 'access-list 20 permit any', 'interface g0/0', 'ip access-group 20 in', 'interface g0/1', 'ip access-group 20 in']) },
      explanation: 'A wildcard mask uses 0 for "this bit must match" and 1 for "ignore this bit", the opposite of a subnet mask. 10.0.12.0 0.0.0.3 matches the four addresses 10.0.12.0 to 10.0.12.3.'
    },
    {
      id: 'd34-trb-wrong-direction', version: 1, type: 'troubleshoot', day: 34, title: 'The list that filters nothing', difficulty: 3,
      tags: ['acl', 'direction', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['access-list 10 deny host 1.1.1.1', 'access-list 10 permit any', 'interface g0/0', 'ip access-group 10 out'] }),
      task: 'Access list 10 on R3 should stop traffic from 1.1.1.1, yet R1 can still ping R3\'s loopback from that address. Fix it.',
      hints: ['Compare "show ip interface g0/0" with what you expect.', 'An outbound list only looks at packets leaving the interface.'],
      checks: BLOCK_R1,
      solution: { R3: config(['interface g0/0', 'no ip access-group 10 out', 'ip access-group 10 in']) },
      explanation: 'Inbound and outbound are from the router\'s point of view. The probe from R1 enters R3 on G0/0, so only an inbound list sees it. Outbound lists also never filter packets that the router itself originates.'
    },
    {
      id: 'd34-trb-implicit-deny', version: 1, type: 'troubleshoot', day: 34, title: 'Everything is blocked', difficulty: 3,
      tags: ['acl', 'implicit-deny', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['access-list 10 deny host 1.1.1.1', 'interface g0/0', 'ip access-group 10 in', 'interface g0/1', 'ip access-group 10 in'] }),
      task: 'Since access list 10 was applied on R3, R2 cannot reach R3 any more. Only R1\'s loopback should be blocked. Fix the list.',
      hints: ['"show access-lists" lists the entries.', 'What happens to a packet that matches no entry?'],
      checks: BLOCK_R1,
      solution: { R3: config(['access-list 10 permit any']) },
      explanation: 'The implicit "deny any" at the end of every list drops whatever no entry matched. A list that only has deny lines therefore blocks all traffic: add an explicit permit.'
    },
    {
      id: 'd34-trb-order', version: 1, type: 'troubleshoot', day: 34, title: 'Entries in the wrong order', difficulty: 3,
      tags: ['acl', 'sequence', 'troubleshooting'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['ip access-list standard FILTER', 'permit any', 'deny host 1.1.1.1', 'exit', 'interface g0/0', 'ip access-group FILTER in'] }),
      task: 'The named list FILTER on R3 is meant to drop traffic from 1.1.1.1, but it lets it through. Fix it without deleting the list.',
      hints: ['"show access-lists FILTER" shows the sequence numbers.', 'Enter the list and give the deny entry a sequence number lower than the permit.'],
      checks: BLOCK_R1,
      solution: { R3: config(['ip access-list standard FILTER', '5 deny host 1.1.1.1']) },
      explanation: 'The first matching entry wins, so "permit any" at sequence 10 makes the deny below it unreachable. A sequence number lets you slot a new entry above it, which a numbered list can only do by being rebuilt.'
    },
    {
      id: 'd34-cfg-vty', version: 1, type: 'config', day: 34, title: 'Who may open a VTY session', difficulty: 2,
      tags: ['acl', 'access-class', 'vty'], blueprint: ['v1.1:5.6'],
      lab: lab('R2'),
      task: 'Only R1 (10.0.12.1) may connect to R2\'s virtual terminal lines. Create standard access list 5 permitting that host, and apply it inbound to line vty 0 4 with access-class.',
      hints: ['An access list on a line uses "access-class", not "ip access-group".'],
      checks: [{ rule: 'running.contains', device: 'R2', line: 'access-list 5 permit 10.0.12.1' }, { rule: 'running.contains', device: 'R2', under: 'line vty 0 4', line: 'access-class 5 in' }],
      solution: { R2: config(['access-list 5 permit host 10.0.12.1', 'line vty 0 4', 'access-class 5 in']) },
      explanation: 'access-class applies an ACL to the lines, so it filters who can start a Telnet or SSH session to the router, whereas access-group filters traffic crossing an interface.'
    },
    {
      id: 'd34-rec-show-access-lists', version: 1, type: 'recall', day: 34, title: 'List the access lists', difficulty: 1,
      tags: ['acl', 'show-commands', 'recall'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['access-list 10 deny host 1.1.1.1', 'access-list 10 permit any', 'interface g0/0', 'ip access-group 10 in'] }),
      task: 'On R3, show every access list with its entries and match counters.',
      hints: ['"show access-lists", or "show ip access-lists".'],
      checks: [show('R3', 'show access-lists')],
      solution: { R3: ['show access-lists'] },
      explanation: 'The number in brackets after an entry, for example (4 matches), counts packets that matched it since the counters were last cleared.'
    },
    {
      id: 'd34-rec-show-ip-interface', version: 1, type: 'recall', day: 34, title: 'Which list is on this interface?', difficulty: 1,
      tags: ['acl', 'show-commands', 'recall'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['access-list 10 deny host 1.1.1.1', 'access-list 10 permit any', 'interface g0/0', 'ip access-group 10 in'] }),
      task: 'On R3, show the IP details of GigabitEthernet0/0, including which access lists are applied to it.',
      hints: ['"show ip interface <name>".'],
      checks: [show('R3', 'show ip interface g0/0')],
      solution: { R3: ['show ip interface g0/0'] },
      explanation: 'The lines "Outgoing access list is ..." and "Inbound  access list is ..." name the lists on the interface, or say "not set".'
    },
    {
      id: 'd34-rec-clear-counters', version: 1, type: 'recall', day: 34, title: 'Reset the match counters', difficulty: 1,
      tags: ['acl', 'counters', 'recall'], blueprint: ['v1.1:5.6'],
      lab: lab('R3', { R3: ['access-list 10 deny host 1.1.1.1', 'access-list 10 permit any'] }),
      task: 'On R3, set every access list match counter back to zero.',
      hints: ['It is a "clear" command.'],
      checks: [show('R3', 'clear access-list counters')],
      solution: { R3: ['clear access-list counters'] },
      explanation: 'Clearing the counters before a test makes it easy to see which entry the test traffic matched.'
    }
  ];

  return { day: 34, title: 'Standard access lists', challenges: CHALLENGES };
});
