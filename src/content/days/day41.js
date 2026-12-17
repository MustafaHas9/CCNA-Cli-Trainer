// src/content/days/day41.js — Day 41 pack: syslog, NTP and SNMP. [P4-12]
CT.define('content/days/day41', [], function () {
  'use strict';
  // R2 (g0/1 10.0.23.1/30) - R3 (g0/1 10.0.23.2/30); R3 is the time source and the log server address is its far side.
  function lab(start, extra) {
    extra = extra || {};
    return {
      preset: 'ospf-triangle',
      devices: {
        R2: { config: ['hostname R2', 'interface g0/1', 'ip address 10.0.23.1 255.255.255.252', 'no shutdown'].concat(extra.R2 || []) },
        R3: { config: ['hostname R3', 'interface g0/1', 'ip address 10.0.23.2 255.255.255.252', 'no shutdown'].concat(extra.R3 || []) }
      },
      start: { device: start, mode: 'priv-exec' }
    };
  }
  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }
  function has(device, line) { return { rule: 'running.contains', device: device, line: line }; }
  function show(device, command) { return { rule: 'command.executed', device: device, command: command, label: device + ' ran "' + command + '"' }; }

  var CHALLENGES = [
    {
      id: 'd41-cfg-syslog', version: 1, type: 'config', day: 41, title: 'Send logs to a syslog server', difficulty: 2,
      tags: ['syslog', 'logging'], blueprint: ['v1.1:4.5'],
      lab: lab('R2'),
      task: 'On R2, send log messages to the syslog server 10.0.23.2, but only messages of level warnings (4) and more severe. Also keep a local 8192-byte log buffer.',
      hints: ['"logging host", "logging trap" and "logging buffered".', 'Severity level 4 is called "warnings".'],
      checks: [has('R2', 'logging host 10.0.23.2'), has('R2', 'logging trap warnings'), has('R2', 'logging buffered 8192')],
      solution: { R2: config(['logging host 10.0.23.2', 'logging trap warnings', 'logging buffered 8192']) },
      explanation: 'The trap level limits what is sent to syslog servers: the level you give and every lower (more severe) number. Buffered logging keeps messages in RAM for "show logging".'
    },
    {
      id: 'd41-cfg-ntp', version: 1, type: 'config', day: 41, title: 'Synchronise a clock with NTP', difficulty: 2,
      tags: ['ntp'], blueprint: ['v1.1:4.2'],
      lab: lab('R2'),
      task: 'Make R3 an NTP master at stratum 3 and point R2 at it (10.0.23.2) so that R2\'s clock synchronises.',
      hints: ['R3: "ntp master 3". R2: "ntp server <address>".'],
      checks: [{ rule: 'ntp.synced', device: 'R2', reference: '10.0.23.2' }, has('R3', 'ntp master 3')],
      solution: { R3: ['enable'].concat(config(['ntp master 3'])), R2: config(['ntp server 10.0.23.2']) },
      explanation: 'A master claims its own clock is authoritative at the given stratum; clients become one stratum higher (here 4). "show ntp status" confirms synchronisation.'
    },
    {
      id: 'd41-trb-ntp-wrong-server', version: 1, type: 'troubleshoot', day: 41, title: 'The clock never synchronises', difficulty: 2,
      tags: ['ntp', 'troubleshooting'], blueprint: ['v1.1:4.2'],
      lab: lab('R2', { R2: ['ntp server 10.0.23.99'], R3: ['ntp master 3'] }),
      task: 'R2 is configured with an NTP server but its clock stays unsynchronised. Find the problem and fix it.',
      hints: ['Compare the configured server with "show ntp associations" and the address on R3.'],
      checks: [{ rule: 'ntp.synced', device: 'R2', reference: '10.0.23.2' }],
      solution: { R2: config(['no ntp server 10.0.23.99', 'ntp server 10.0.23.2']) },
      explanation: 'The configured address does not belong to any reachable NTP server, so the association never gets a reference clock.'
    },
    {
      id: 'd41-cfg-snmp', version: 1, type: 'config', day: 41, title: 'Read-only SNMP community', difficulty: 1,
      tags: ['snmp'], blueprint: ['v1.1:4.5'],
      lab: lab('R2'),
      task: 'On R2, create the read-only SNMP community "monitor" and set the location to "Lab1" and the contact to "noc@lab.local".',
      hints: ['"snmp-server community <name> RO".'],
      checks: [has('R2', 'snmp-server community monitor RO'), has('R2', 'snmp-server location Lab1'), has('R2', 'snmp-server contact noc@lab.local')],
      solution: { R2: config(['snmp-server community monitor RO', 'snmp-server location Lab1', 'snmp-server contact noc@lab.local']) },
      explanation: 'The community string acts like a password; RO lets the manager read but not change values. Prefer SNMPv3 in production.'
    },
    {
      id: 'd41-rec-ntp', version: 1, type: 'recall', day: 41, title: 'List NTP associations', difficulty: 1,
      tags: ['ntp', 'show', 'recall'], blueprint: ['v1.1:4.2'],
      lab: lab('R2', { R2: ['ntp server 10.0.23.2'], R3: ['ntp master 3'] }),
      task: 'On R2, display the NTP associations (the servers it talks to).',
      hints: ['"show ntp ..."'],
      checks: [show('R2', 'show ntp associations')],
      solution: { R2: ['show ntp associations'] },
      explanation: 'The asterisk marks the peer the clock is synchronised to; st is its stratum.'
    },
    {
      id: 'd41-rec-logging', version: 1, type: 'recall', day: 41, title: 'Show the logging configuration', difficulty: 1,
      tags: ['syslog', 'show', 'recall'], blueprint: ['v1.1:4.5'],
      lab: lab('R2', { R2: ['logging host 10.0.23.2'] }),
      task: 'On R2, display the logging settings and the log buffer.',
      hints: ['"show logging".'],
      checks: [show('R2', 'show logging')],
      solution: { R2: ['show logging'] },
      explanation: 'It lists the severity level for console, monitor, buffer and trap logging and each syslog host.'
    }
  ];

  return { day: 41, title: 'Syslog, NTP and SNMP', challenges: CHALLENGES };
});