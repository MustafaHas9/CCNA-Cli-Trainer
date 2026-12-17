// src/commands/interface/storm-control.js — "storm-control {broadcast|multicast|unicast} level ..." and "storm-control action ...". [P4-20]
CT.define('commands/interface/storm-control', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var SCOPE = { ifKinds: ['l2'] };
  var BASE = { 'storm-control': 'Storm control configuration' };
  var KINDS = ['broadcast', 'multicast', 'unicast'];

  function pct(text) {
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
    var n = Number(text);
    return n >= 0 && n <= 100 ? n : null;
  }
  function fmt(n) { return n.toFixed(2); }
  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { if (ctx.config.interfaces[name].storm) fn(ctx.config.interfaces[name].storm); });
    ctx.configChanged('config');
  }

  return [
    {
      id: 'if.storm-control.level', modes: MODES, scope: SCOPE,
      syntax: 'storm-control {broadcast|multicast|unicast}:kind level <word:level> [<word:lower>]',
      help: Object.assign({}, BASE, {
        broadcast: 'Broadcast address storm control', multicast: 'Multicast address storm control', unicast: 'Unicast address storm control',
        level: 'Set storm suppression level', '<word:level>': 'Enter rising threshold, 0.00 - 100.00', '<word:lower>': 'Enter falling threshold, 0.00 - 100.00'
      }),
      no: { syntax: 'storm-control {broadcast|multicast|unicast}:kind level' },
      render: {
        section: 'interface', order: 32,
        lines: function (ifc) {
          var s = ifc.storm;
          var out = [];
          if (!s) return out;
          KINDS.forEach(function (k) {
            if (s[k]) out.push(' storm-control ' + k + ' level ' + fmt(s[k].level) + (s[k].lower === null ? '' : ' ' + fmt(s[k].lower)));
          });
          return out;
        }
      },
      examples: ['interface FastEthernet0/1\n storm-control broadcast level 50.00 30.00'], examplesOn: 'switch',
      run: function (ctx) {
        if (ctx.negated) { each(ctx, function (s) { s[ctx.args.kind] = null; }); return; }
        var level = pct(ctx.args.level);
        var lower = ctx.args.lower === undefined ? null : pct(ctx.args.lower);
        if (level === null || (ctx.args.lower !== undefined && lower === null)) { ctx.out.print('% Invalid storm control level. Use a value from 0.00 to 100.00.'); return; }
        if (lower !== null && lower > level) { ctx.out.print('% Falling threshold must be lower than or equal to the rising threshold.'); return; }
        each(ctx, function (s) { s[ctx.args.kind] = { level: level, lower: lower }; });
      }
    },
    {
      id: 'if.storm-control.action', modes: MODES, scope: SCOPE,
      syntax: 'storm-control action {shutdown|trap}:action',
      help: Object.assign({}, BASE, { action: 'Action to take for storm-control', shutdown: 'Shutdown this interface if a storm occurs', trap: 'Send SNMP trap if a storm occurs' }),
      no: { syntax: 'storm-control action' },
      render: { section: 'interface', order: 33, lines: function (ifc) { return ifc.storm && ifc.storm.action ? [' storm-control action ' + ifc.storm.action] : []; } },
      examples: ['interface FastEthernet0/1\n storm-control action shutdown'], examplesOn: 'switch',
      run: function (ctx) { each(ctx, function (s) { s.action = ctx.negated ? null : ctx.args.action; }); }
    }
  ];
});