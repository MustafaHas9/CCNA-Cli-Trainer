// src/commands/global/errdisable.js — "errdisable recovery": err-disabled ports that heal themselves. [P4-13]
CT.define('commands/global/errdisable', [], function () {
  'use strict';

  var SWITCH = { 'errdisable': { deviceKinds: ['switch'] } };
  var CAUSES = ['all', 'arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'dtp-flap', 'link-flap', 'loopback', 'pagp-flap', 'psecure-violation', 'security-violation', 'storm-control', 'udld'];
  var HELP = {
    errdisable: 'Error disable', recovery: 'Configure errdisable recovery', cause: 'Enable error disable recovery for application', interval: 'Error disable recovery timer value',
    '<number(30-86400):seconds>': 'timer-interval(sec)', '<word:cause>': 'Error disable cause'
  };

  return [
    {
      id: 'global.errdisable.recovery.cause', modes: ['global-config'], altScope: SWITCH,
      syntax: 'errdisable recovery cause <word:cause>', help: HELP, no: { syntax: 'errdisable recovery cause <word:cause>' },
      render: {
        section: 'errdisable', order: 10,
        lines: function (tree) {
          if (!tree.errdisable) return [];
          var out = tree.errdisable.recovery.map(function (c) { return 'errdisable recovery cause ' + c; });
          if (tree.errdisable.interval !== 300) out.push('errdisable recovery interval ' + tree.errdisable.interval);
          return out;
        }
      },
      examples: ['errdisable recovery cause psecure-violation', 'errdisable recovery interval 60'], examplesOn: 'switch',
      run: function (ctx) {
        var cause = String(ctx.args.cause).toLowerCase();
        if (CAUSES.indexOf(cause) === -1) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
        var list = ctx.config.errdisable.recovery, at = list.indexOf(cause);
        if (ctx.negated) { if (at !== -1) list.splice(at, 1); } else if (at === -1) list.push(cause);
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.errdisable.recovery.interval', modes: ['global-config'], altScope: SWITCH,
      syntax: 'errdisable recovery interval <number(30-86400):seconds>', help: HELP, no: { syntax: 'errdisable recovery interval' },
      run: function (ctx) { ctx.config.errdisable.interval = ctx.negated ? 300 : ctx.args.seconds; ctx.configChanged('config'); }
    }
  ];
});