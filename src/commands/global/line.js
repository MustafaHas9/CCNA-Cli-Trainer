// src/commands/global/line.js — "line console|aux|vty": select a terminal line to configure. [P1-11]
// V1 only has the three fixed line blocks in the profile (con 0, aux 0, vty 0 4); other numbers are
// accepted syntactically (for realistic "?"/Tab) but resolve to those same blocks.
CT.define('commands/global/line', [], function () {
  'use strict';

  function lineKeyFor(args) {
    if (args.kind === 'vty') return 'vty ' + args.vtyFirst + ' ' + args.vtyLast;
    if (args.kind === 'console') return 'con ' + args.conFirst;
    return 'aux ' + args.auxFirst;
  }

  return {
    id: 'global.line',
    modes: ['global-config'],
    syntax: 'line {console <number(0-0):conFirst>|aux <number(0-0):auxFirst>|vty <number(0-15):vtyFirst> <number(1-15):vtyLast>}:kind',
    help: {
      line: 'Configure a terminal line',
      console: 'Primary terminal line',
      vty: 'Virtual terminal',
      aux: 'Auxiliary line',
      '<number(0-0):conFirst>': 'First Line number',
      '<number(0-0):auxFirst>': 'First Line number',
      '<number(0-15):vtyFirst>': 'First Line number',
      '<number(1-15):vtyLast>': 'Last Line number'
    },
    run: function (ctx) {
      var key = lineKeyFor(ctx.args);
      if (!ctx.config.lines[key]) {
        ctx.config.lines[key] = { password: null, passwordEncrypted: false, login: false, execTimeout: [10, 0], loggingSynchronous: false };
      }
      ctx.enterMode('config-line', { line: key });
    }
  };
});
