// src/commands/global/boilerplate.js — literal template lines accepted silently, hidden from "?". [P1-10]
// These are real IOS global-config lines that `show running-config` always prints verbatim (profile
// constants, IOS-BEHAVIOR §13.1) and that config-loader.replay() must therefore be able to re-parse.
// They have no visible effect in V1 (no toggle exists yet), so their handler is a no-op.
CT.define('commands/global/boilerplate', [], function () {
  'use strict';

  function hidden(id, syntax, help, render) {
    var spec = { id: id, modes: ['global-config'], syntax: syntax, hidden: true, help: help, run: function () {} };
    if (render) spec.render = render;
    return spec;
  }

  return [
    hidden('global.boilerplate.version-switch', 'version 15.0', { version: 'Set system version number', '15.0': 'Version number' }),
    hidden('global.boilerplate.version', 'version 15.1', { version: 'Set system version number', '15.1': 'Version number' }),
    hidden(
      'global.boilerplate.no-timestamps-log',
      'no service timestamps log datetime msec',
      { service: 'Modify use of network based services', timestamps: 'Timestamp debug/log messages', log: 'Timestamp log messages', datetime: 'Timestamp with date and time', msec: 'Include milliseconds in timestamp' },
      { section: 'service', order: 10, lines: function () { return ['no service timestamps log datetime msec']; } }
    ),
    hidden(
      'global.boilerplate.no-timestamps-debug',
      'no service timestamps debug datetime msec',
      { service: 'Modify use of network based services', timestamps: 'Timestamp debug/log messages', debug: 'Timestamp debug messages', datetime: 'Timestamp with date and time', msec: 'Include milliseconds in timestamp' },
      { section: 'service', order: 11, lines: function () { return ['no service timestamps debug datetime msec']; } }
    ),
    hidden('global.boilerplate.ip-cef', 'ip cef', { ip: 'Global IP configuration subcommands', cef: 'Cisco Express Forwarding' }),
    hidden('global.boilerplate.no-ipv6-cef', 'no ipv6 cef', { ipv6: 'Global IPv6 configuration commands', cef: 'Cisco Express Forwarding for IPv6' }),
    hidden(
      'global.boilerplate.license-udi',
      'license udi pid <word:pid> sn <word:sn>',
      { license: 'Configure license features', udi: 'Unique Device Identifier', pid: 'Product ID', '<word:pid>': 'Product ID value', sn: 'Serial Number', '<word:sn>': 'Serial number value' }
    ),
    hidden('global.boilerplate.spanning-tree-extend', 'spanning-tree extend system-id', { 'spanning-tree': 'Spanning Tree Subsystem', extend: 'Spanning Tree 802.1t extensions', 'system-id': 'Extend system-id into priority portion of the bridge id' }),
    hidden('global.boilerplate.ip-classless', 'ip classless', { ip: 'Global IP configuration subcommands', classless: 'Enable classless routing behavior' }),
    hidden(
      'global.boilerplate.ip-flow-export-version',
      'ip flow-export version 9',
      { ip: 'Global IP configuration subcommands', 'flow-export': 'Configure NetFlow export', version: 'NetFlow export version', '9': 'NetFlow version 9' }
    )
  ];
});
