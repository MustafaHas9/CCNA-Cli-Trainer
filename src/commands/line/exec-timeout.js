// src/commands/line/exec-timeout.js — "exec-timeout": idle timeout before the EXEC session is dropped. [P1-11]
CT.define('commands/line/exec-timeout', [], function () {
  'use strict';
  return {
    id: 'line.exec-timeout',
    modes: ['config-line'],
    syntax: 'exec-timeout <number(0-35791):minutes> [<number(0-2147483):seconds>]',
    help: {
      'exec-timeout': 'Set the EXEC timeout',
      '<number(0-35791):minutes>': 'Timeout in minutes',
      '<number(0-2147483):seconds>': 'Timeout in seconds'
    },
    no: { syntax: 'exec-timeout' },
    render: {
      section: 'line',
      order: 10,
      lines: function (lineNode) {
        var et = lineNode.execTimeout;
        if (et[0] === 10 && et[1] === 0) return [];
        return [' exec-timeout ' + et[0] + ' ' + et[1]];
      }
    },
    examples: ['line console 0\n exec-timeout 0 1'],
    run: function (ctx) {
      var line = ctx.config.lines[ctx.modeContext.line];
      line.execTimeout = ctx.negated ? [10, 0] : [ctx.args.minutes, ctx.args.seconds || 0];
      ctx.configChanged('config');
    }
  };
});
