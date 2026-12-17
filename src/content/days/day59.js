// src/content/days/day59.js — Day 59 pack: AAA (local authentication, method lists, RADIUS and TACACS+ servers). [P4-21]
CT.define('content/days/day59', [], function () {
  'use strict';
  function lab(lines) { return { preset: 'r1-only', devices: { R1: { config: ['hostname R1'].concat(lines || []) } }, start: { device: 'R1', mode: 'priv-exec' } }; }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(line, under) { var c = { rule: 'running.contains', device: 'R1', line: line }; if (under) c.under = under; return c; }

  var CHALLENGES = [
    {
      id: 'd59-cfg-local', version: 1, type: 'config', day: 59, title: 'Local AAA for logins', difficulty: 2,
      tags: ['aaa', 'local'], blueprint: ['v1.1:5.8'],
      lab: lab(),
      task: 'On R1 turn on the new AAA model and make every login use the local user database. Create the user admin with the secret Cisco123.',
      hints: ['"aaa new-model" first; the lists only exist afterwards.', 'The default list is named "default".'],
      checks: [has('aaa new-model'), has('aaa authentication login default local'), { rule: 'running.matches', device: 'R1', pattern: '^username admin secret 5 ', label: 'R1 has the user admin with a secret' }],
      solution: { R1: config(['username admin secret Cisco123', 'aaa new-model', 'aaa authentication login default local']) },
      explanation: 'With aaa new-model the lines no longer use "login" with a line password: every login follows an authentication method list. "local" checks the username database on the device.'
    },
    {
      id: 'd59-cfg-radius', version: 1, type: 'config', day: 59, title: 'Define a RADIUS server', difficulty: 2,
      tags: ['aaa', 'radius'], blueprint: ['v1.1:5.8'],
      lab: lab(['aaa new-model']),
      task: 'Define a RADIUS server named RAD1 at 10.1.1.10 with the shared key radsecret and use it for logins, with the local database as the fallback.',
      hints: ['"radius server RAD1" enters a sub-mode: "address ipv4 ..." and "key ...".', 'The method list is "group radius local".'],
      checks: [has(' address ipv4 10.1.1.10 auth-port 1645 acct-port 1646', 'radius server RAD1'), has(' key radsecret', 'radius server RAD1'), has('aaa authentication login default group radius local')],
      solution: { R1: config(['radius server RAD1', 'address ipv4 10.1.1.10', 'key radsecret', 'exit', 'aaa authentication login default group radius local']) },
      explanation: 'RADIUS authenticates over UDP (1812/1813 in current IOS, 1645/1646 by default on older software). Listing local last keeps the device reachable when the server does not answer.'
    },
    {
      id: 'd59-cfg-tacacs', version: 1, type: 'config', day: 59, title: 'TACACS+ with authorization and accounting', difficulty: 3,
      tags: ['aaa', 'tacacs'], blueprint: ['v1.1:5.8'],
      lab: lab(['aaa new-model']),
      task: 'Define a TACACS+ server TAC1 at 10.1.1.20 with the key tacsecret. Authenticate logins and authorize exec sessions with "group tacacs+ local", and record exec accounting with start-stop on tacacs+.',
      hints: ['TACACS+ separates authentication, authorization and accounting; each has its own "aaa" command.'],
      checks: [has(' address ipv4 10.1.1.20', 'tacacs server TAC1'), has(' key tacsecret', 'tacacs server TAC1'), has('aaa authentication login default group tacacs+ local'), has('aaa authorization exec default group tacacs+ local'), has('aaa accounting exec default start-stop group tacacs+')],
      solution: { R1: config(['tacacs server TAC1', 'address ipv4 10.1.1.20', 'key tacsecret', 'exit', 'aaa authentication login default group tacacs+ local', 'aaa authorization exec default group tacacs+ local', 'aaa accounting exec default start-stop group tacacs+']) },
      explanation: 'Authentication proves who you are, authorization decides what you may do, accounting records what you did. TACACS+ keeps the three separate and encrypts the whole payload, RADIUS combines authentication and authorization.'
    },
    {
      id: 'd59-trb-lockout', version: 1, type: 'troubleshoot', day: 59, title: 'Nobody can log in on the console', difficulty: 3,
      tags: ['aaa', 'troubleshooting', 'fallback'], blueprint: ['v1.1:5.8'],
      lab: lab(['username admin secret Cisco123', 'tacacs server TAC1', 'address ipv4 10.1.1.20', 'key tacsecret', 'exit', 'aaa new-model', 'aaa authentication login default group tacacs+']),
      task: 'The TACACS+ server is unreachable and the default login list has no other method, so even the local user admin is refused. Keep TACACS+ as the first method but make admin able to log in when the server is down.',
      hints: ['Look at "show running-config | section aaa".', 'A method list is tried in order; the next method is used only when the server does not answer.'],
      checks: [has('aaa authentication login default group tacacs+ local')],
      solution: { R1: config(['aaa authentication login default group tacacs+ local']) },
      explanation: 'A list with only "group tacacs+" fails when the server is down. Adding "local" as the last method is the standard safety net.'
    },
    {
      id: 'd59-cfg-vty-list', version: 1, type: 'config', day: 59, title: 'A named list for the VTY lines', difficulty: 2,
      tags: ['aaa', 'vty'], blueprint: ['v1.1:5.8'],
      lab: lab(['username admin secret Cisco123', 'aaa new-model']),
      task: 'Create an authentication list named VTY that uses the local database and apply it to the five VTY lines (0 4).',
      hints: ['A named list does nothing until a line points at it: "login authentication <name>".'],
      checks: [has('aaa authentication login VTY local'), has(' login authentication VTY', 'line vty 0 4')],
      solution: { R1: config(['aaa authentication login VTY local', 'line vty 0 4', 'login authentication VTY']) },
      explanation: 'Only the "default" list applies automatically. Any other list is used by the lines that name it with "login authentication".'
    },
    {
      id: 'd59-rec-aaa', version: 1, type: 'recall', day: 59, title: 'Review the AAA configuration', difficulty: 1,
      tags: ['aaa', 'show', 'recall'], blueprint: ['v1.1:5.8'],
      lab: lab(['aaa new-model', 'aaa authentication login default local']),
      task: 'On R1, display the running configuration to review the AAA method lists.',
      hints: ['"show running-config" (add "| section aaa" to filter).'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show running-config', label: 'R1 ran "show running-config"' }],
      solution: { R1: ['show running-config'] },
      explanation: 'AAA has no dedicated summary command on a small router: the method lists appear as "aaa ..." lines in the running configuration.'
    }
  ];

  return { day: 59, title: 'AAA', challenges: CHALLENGES };
});