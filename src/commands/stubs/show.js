// src/commands/stubs/show.js — the complete PT "show" subcommand catalog not yet implemented. [P1-09]
// See commands/stubs/exec.js for the shadowing contract. "clock", "history" and "version" are
// deliberately listed here too (IOS-BEHAVIOR §6.6's catalog is complete) even though they are
// implemented for real in this same task; the registry shadows these three stub entries.
CT.define('commands/stubs/show', [], function () {
  'use strict';

  function stub(id, modes, keyword, helpText, scope) {
    var spec = {
      id: id,
      stub: true,
      modes: modes,
      syntax: 'show ' + keyword + ' [<line:rest>]',
      help: { show: 'Show running system information', '<line:rest>': 'Not yet implemented' }
    };
    spec.help[keyword] = helpText;
    if (scope) spec.scope = scope;
    return spec;
  }

  var MODES = ['user-exec', 'priv-exec'];
  var SWITCH = { deviceKinds: ['switch'] };

  var words = [
    ['aaa', 'Show AAA values'],
    ['access-lists', 'List access lists'],
    ['arp', 'ARP table'],
    ['cdp', 'CDP information'],
    ['class-map', 'Show QoS Class Map'],
    ['clock', 'Display the system clock'],
    ['controllers', 'Interface controllers status'],
    ['crypto', 'Encryption module'],
    ['debugging', 'State of each debugging option'],
    ['dhcp', 'Dynamic Host Configuration Protocol status'],
    ['file', 'Show filesystem information'],
    ['flash:', 'display information about flash: file system'],
    ['history', 'Display the session command history'],
    ['hosts', 'IP domain-name, lookup style, nameservers, and host table'],
    ['interfaces', 'Interface status and configuration'],
    ['ip', 'IP information'],
    ['ipv6', 'IPv6 information'],
    ['license', 'Show license information'],
    ['line', 'TTY line information'],
    ['lldp', 'LLDP information'],
    ['logging', 'Show the contents of logging buffers'],
    ['ntp', 'Network time protocol'],
    ['privilege', 'Show current privilege level'],
    ['processes', 'Active process statistics'],
    ['protocols', 'Active network routing protocols'],
    ['running-config', 'Current operating configuration'],
    ['sessions', 'Information about Telnet connections'],
    ['snmp', 'snmp statistics'],
    ['spanning-tree', 'Spanning tree topology'],
    ['ssh', 'Status of SSH server connections'],
    ['startup-config', 'Contents of startup configuration'],
    ['tcp', 'Status of TCP connections'],
    ['tech-support', 'Show system information for Tech-Support'],
    ['terminal', 'Display terminal configuration parameters'],
    ['users', 'Display information about terminal lines'],
    ['version', 'System hardware and software status']
  ];

  var switchWords = [
    ['mac', 'MAC configuration'],
    ['vlan', 'VTP VLAN status'],
    ['vtp', 'VTP information']
  ];

  return words.map(function (w) { return stub('stub.show.' + w[0].replace(':', ''), MODES, w[0], w[1]); })
    .concat(switchWords.map(function (w) { return stub('stub.show.' + w[0], MODES, w[0], w[1], SWITCH); }));
});
