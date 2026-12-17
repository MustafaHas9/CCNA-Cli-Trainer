// src/commands/interface/port-security.js — "switchport port-security ...": limit and pin the MAC addresses a port accepts. [P4-13]
CT.define('commands/interface/port-security', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var L2 = { ifKinds: ['l2', 'pchan'] }; // the shared switchport keyword stays visible on port-channels
  // The shared switchport keyword also stays visible on a routed port of a multilayer switch (plain "switchport" undoes "no switchport").
  var ONLY_L2 = { switchport: { ifKinds: ['l2', 'pchan', 'routed'], needL3For: ['routed'] }, 'port-security': { ifKinds: ['l2'] } };
  var BASE = { switchport: 'Set switching mode characteristics', 'port-security': 'Security related command' };
  var STATIC_MODES = ['access', 'trunk'];

  function help(extra) { return Object.assign({}, BASE, extra); }
  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { var ps = ctx.config.interfaces[name].portSec; if (ps) fn(ps, name); });
    ctx.configChanged('config');
  }

  function spec(id, syntax, extraHelp, noSyntax, order, lines, example, run) {
    var s = {
      id: id, modes: MODES, scope: L2, altScope: ONLY_L2, syntax: syntax, help: help(extraHelp), no: { syntax: noSyntax },
      examples: [example], examplesOn: 'switch', run: run
    };
    if (lines) s.render = { section: 'interface', order: order, lines: function (ifc) { return ifc.portSec ? lines(ifc.portSec) : []; } };
    return s;
  }

  return [
    spec('if.port-security', 'switchport port-security', {}, 'switchport port-security', 30,
      function (ps) { return ps.enabled ? [' switchport port-security'] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security',
      function (ctx) {
        if (!ctx.negated) {
          var bad = ctx.modeContext.interfaces.filter(function (name) {
            var mode = ctx.config.interfaces[name].switchport.mode;
            return STATIC_MODES.indexOf(mode) === -1;
          })[0];
          if (bad) { ctx.out.print('Command rejected: ' + bad + ' is a dynamic port.'); return; }
        }
        each(ctx, function (ps) { ps.enabled = !ctx.negated; });
      }),

    spec('if.port-security.maximum', 'switchport port-security maximum <number(1-4097):count>',
      { maximum: 'Max secure addresses', '<number(1-4097):count>': 'Maximum addresses' }, 'switchport port-security maximum', 31,
      function (ps) { return ps.enabled && ps.max !== 1 ? [' switchport port-security maximum ' + ps.max] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security maximum 2',
      function (ctx) { each(ctx, function (ps) { ps.max = ctx.negated ? 1 : ctx.args.count; }); }),

    spec('if.port-security.violation', 'switchport port-security violation {protect|restrict|shutdown}:mode',
      { violation: 'Security Violation Mode', protect: 'Security Violation Protect Mode', restrict: 'Security Violation Restrict Mode', shutdown: 'Security Violation Shutdown Mode' },
      'switchport port-security violation', 32,
      function (ps) { return ps.enabled && ps.violation !== 'shutdown' ? [' switchport port-security violation ' + ps.violation] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security violation restrict',
      function (ctx) { each(ctx, function (ps) { ps.violation = ctx.negated ? 'shutdown' : ctx.args.mode; }); }),

    spec('if.port-security.mac-address', 'switchport port-security mac-address <mac:mac>',
      { 'mac-address': 'Secure mac address', '<mac:mac>': '48 bit mac address' }, 'switchport port-security mac-address <mac:mac>', 33,
      function (ps) { return ps.enabled ? ps.macs.filter(function (m) { return !m.sticky; }).map(function (m) { return ' switchport port-security mac-address ' + m.mac; }) : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security mac-address 0001.0001.0001',
      function (ctx) {
        each(ctx, function (ps) {
          var at = ps.macs.findIndex(function (m) { return m.mac === ctx.args.mac; });
          if (ctx.negated) { if (at !== -1) ps.macs.splice(at, 1); }
          else if (at === -1) ps.macs.push({ mac: ctx.args.mac, sticky: false });
        });
      }),

    spec('if.port-security.mac-address.sticky', 'switchport port-security mac-address sticky',
      { 'mac-address': 'Secure mac address', sticky: 'Configure dynamic secure addresses as sticky' }, 'switchport port-security mac-address sticky', 34,
      function (ps) { return ps.enabled && ps.sticky ? [' switchport port-security mac-address sticky'] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security mac-address sticky',
      function (ctx) {
        each(ctx, function (ps) {
          ps.sticky = !ctx.negated;
          if (ctx.negated) ps.macs = ps.macs.filter(function (m) { return !m.sticky; }); // sticky entries turn back into dynamic ones
        });
      }),

    spec('if.port-security.mac-address.sticky.address', 'switchport port-security mac-address sticky <mac:mac>',
      { 'mac-address': 'Secure mac address', sticky: 'Configure dynamic secure addresses as sticky', '<mac:mac>': '48 bit mac address' }, 'switchport port-security mac-address sticky <mac:mac>', 35,
      function (ps) { return ps.enabled ? ps.macs.filter(function (m) { return m.sticky; }).map(function (m) { return ' switchport port-security mac-address sticky ' + m.mac; }) : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security mac-address sticky\n switchport port-security mac-address sticky 0001.0001.0001',
      function (ctx) {
        each(ctx, function (ps) {
          var at = ps.macs.findIndex(function (m) { return m.mac === ctx.args.mac; });
          if (ctx.negated) { if (at !== -1) ps.macs.splice(at, 1); }
          else if (at === -1) ps.macs.push({ mac: ctx.args.mac, sticky: true });
        });
      }),

    spec('if.port-security.aging.time', 'switchport port-security aging time <number(0-1440):minutes>',
      { aging: 'Port-security aging commands', time: 'Port-security aging time', '<number(0-1440):minutes>': 'Aging time in minutes. Enter a value between 0 and 1440' }, 'switchport port-security aging time', 36,
      function (ps) { return ps.enabled && ps.aging.time ? [' switchport port-security aging time ' + ps.aging.time] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security aging time 10',
      function (ctx) { each(ctx, function (ps) { ps.aging.time = ctx.negated ? 0 : ctx.args.minutes; }); }),

    spec('if.port-security.aging.type', 'switchport port-security aging type {absolute|inactivity}:type',
      { aging: 'Port-security aging commands', type: 'Port-security aging type', absolute: 'Absolute aging (default)', inactivity: 'Aging based on inactivity time period' }, 'switchport port-security aging type', 37,
      function (ps) { return ps.enabled && ps.aging.type !== 'absolute' ? [' switchport port-security aging type ' + ps.aging.type] : []; },
      'interface FastEthernet0/1\n switchport mode access\n switchport port-security\n switchport port-security aging type inactivity',
      function (ctx) { each(ctx, function (ps) { ps.aging.type = ctx.negated ? 'absolute' : ctx.args.type; }); })
  ];
});