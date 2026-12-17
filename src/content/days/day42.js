// src/content/days/day42.js — Day 42 pack: local users, SSH and banners. [P4-12]
CT.define('content/days/day42', [], function () {
  'use strict';
  function lab(start, lines) {
    return { preset: 'ospf-triangle', devices: { R1: { config: ['hostname R1'].concat(lines || []) } }, start: { device: start, mode: 'priv-exec' } };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  function show(device, command) { return { rule: 'command.executed', device: device, command: command, label: device + ' ran "' + command + '"' }; }

  var CHALLENGES = [
    {
      id: 'd42-cfg-ssh', version: 1, type: 'config', day: 42, title: 'Enable SSH on the VTY lines', difficulty: 3,
      tags: ['ssh', 'users', 'vty'], blueprint: ['v1.1:5.3', 'v1.1:5.4'],
      lab: lab('R1'),
      task: 'On R1 (hostname already set): use the domain lab.local, create a local user "admin" with privilege 15 and the secret Cisco123, generate a 1024-bit RSA key, use SSH version 2, and make VTY lines 0-4 check the local user database and accept SSH only.',
      hints: ['SSH needs a hostname and a domain name before keys can be generated.', '"crypto key generate rsa modulus 1024", then under "line vty 0 4": "login local" and "transport input ssh".'],
      checks: [has('R1', 'ip domain-name lab.local'), { rule: 'ssh.keys', device: 'R1', minBits: 768 }, has('R1', 'ip ssh version 2'),
        { rule: 'running.matches', device: 'R1', pattern: '^username admin privilege 15 secret 5 ', label: 'a local user admin with privilege 15 and a secret' },
        has('R1', ' login local'), has('R1', ' transport input ssh')],
      solution: { R1: config(['ip domain-name lab.local', 'username admin privilege 15 secret Cisco123', 'crypto key generate rsa modulus 1024', 'ip ssh version 2', 'line vty 0 4', 'login local', 'transport input ssh']) },
      explanation: 'SSH needs an RSA key pair, and the key name comes from hostname plus domain name. "login local" makes the line use the local usernames, and "transport input ssh" refuses Telnet.'
    },
    {
      id: 'd42-trb-no-domain', version: 1, type: 'troubleshoot', day: 42, title: 'Key generation is refused', difficulty: 2,
      tags: ['ssh', 'troubleshooting'], blueprint: ['v1.1:5.3'],
      lab: lab('R1'),
      task: 'Generating an RSA key on R1 fails with a message about a missing name. Fix the missing prerequisite and generate a 1024-bit key.',
      hints: ['The message names what to define first.'],
      checks: [{ rule: 'ssh.keys', device: 'R1', minBits: 1024 }],
      solution: { R1: config(['ip domain-name lab.local', 'crypto key generate rsa modulus 1024']) },
      explanation: 'Key pairs are named <hostname>.<domain>, so both must exist before generating.'
    },
    {
      id: 'd42-cfg-banner', version: 1, type: 'config', day: 42, title: 'Set a login banner', difficulty: 1,
      tags: ['banner'], blueprint: ['v1.1:5.3'],
      lab: lab('R1'),
      task: 'On R1, set the message-of-the-day banner to "Authorized access only" using # as the delimiter.',
      hints: ['"banner motd #text#" on one line.'],
      checks: [has('R1', 'banner motd ^CAuthorized access only^C')],
      solution: { R1: config(['banner motd #Authorized access only#']) },
      explanation: 'The first character after the banner type is the delimiter; IOS shows it as ^C in the configuration.'
    },
    {
      id: 'd42-cfg-user-password', version: 1, type: 'config', day: 42, title: 'Encrypt stored passwords', difficulty: 1,
      tags: ['users', 'password'], blueprint: ['v1.1:5.3'],
      lab: lab('R1', ['username bob password cisco']),
      task: 'On R1 the password of the local user bob is stored in plain text. Make the configuration store it obscured.',
      hints: ['It is a "service ..." command.'],
      checks: [{ rule: 'running.matches', device: 'R1', pattern: '^username bob password 7 ', label: 'bob\'s password is stored as type 7' }],
      solution: { R1: config(['service password-encryption']) },
      explanation: 'Type 7 is reversible obfuscation, not real protection; a "secret" (type 5/9) is hashed.'
    },
    {
      id: 'd42-rec-ssh', version: 1, type: 'recall', day: 42, title: 'Check the SSH status', difficulty: 1,
      tags: ['ssh', 'show', 'recall'], blueprint: ['v1.1:5.3'],
      lab: lab('R1', ['ip domain-name lab.local', 'crypto key generate rsa modulus 1024']),
      task: 'On R1, display the SSH server status and version.',
      hints: ['"show ip ssh".'],
      checks: [show('R1', 'show ip ssh')],
      solution: { R1: ['show ip ssh'] },
      explanation: 'It shows whether SSH is enabled and which protocol version is offered (1.99 means both 1 and 2).'
    }
  ];

  return { day: 42, title: 'Local users, SSH and banners', challenges: CHALLENGES };
});