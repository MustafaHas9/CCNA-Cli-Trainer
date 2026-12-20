// src/commands/global/lldp.js — "lldp run", "lldp timer", "lldp holdtime" and "lldp reinit": LLDP settings for the whole device.
CT.define('commands/global/lldp', [], function () {
  'use strict';

  var BASE = { lldp: 'Global LLDP configuration subcommands' };
  function help(extra) { return Object.assign({}, BASE, extra); }

  return [
    {
      id: 'global.lldp.run',
      modes: ['global-config'],
      syntax: 'lldp run',
      help: help({ run: 'Enable LLDP' }),
      no: { syntax: 'lldp run' },
      // Off by default, so "lldp run" shows in the config only when it is on, followed by any non-default timers.
      render: {
        section: 'lldp', order: 10,
        lines: function (tree) {
          var l = tree.lldp;
          if (!l) return [];
          var out = l.run ? ['lldp run'] : [];
          if (l.timer !== 30) out.push('lldp timer ' + l.timer);
          if (l.holdtime !== 120) out.push('lldp holdtime ' + l.holdtime);
          if (l.reinit !== 2) out.push('lldp reinit ' + l.reinit);
          return out;
        }
      },
      examples: ['lldp run'],
      run: function (ctx) {
        ctx.config.lldp.run = !ctx.negated;
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.lldp.timer',
      modes: ['global-config'],
      syntax: 'lldp timer <number(5-65534):seconds>',
      help: help({ timer: 'Specify rate at which LLDP packets are sent (default 30 sec)', '<number(5-65534):seconds>': 'LLDP packet rate' }),
      no: { syntax: 'lldp timer' },
      examples: ['lldp timer 10'],
      run: function (ctx) {
        ctx.config.lldp.timer = ctx.negated ? 30 : ctx.args.seconds;
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.lldp.holdtime',
      modes: ['global-config'],
      syntax: 'lldp holdtime <number(0-65535):seconds>',
      help: help({ holdtime: 'Specify the holdtime of LLDP packets (default 120 sec)', '<number(0-65535):seconds>': 'LLDP holdtime (in sec)' }),
      no: { syntax: 'lldp holdtime' },
      examples: ['lldp holdtime 60'],
      run: function (ctx) {
        ctx.config.lldp.holdtime = ctx.negated ? 120 : ctx.args.seconds;
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.lldp.reinit',
      modes: ['global-config'],
      syntax: 'lldp reinit <number(2-5):seconds>',
      help: help({ reinit: 'Specify delay for LLDP initialization on any interface (default 2 sec)', '<number(2-5):seconds>': 'Delay for LLDP initialization (in sec)' }),
      no: { syntax: 'lldp reinit' },
      examples: ['lldp reinit 3'],
      run: function (ctx) {
        ctx.config.lldp.reinit = ctx.negated ? 2 : ctx.args.seconds;
        ctx.configChanged('config');
      }
    }
  ];
});
