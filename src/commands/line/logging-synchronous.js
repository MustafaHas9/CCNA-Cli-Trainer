// src/commands/line/logging-synchronous.js — "logging synchronous": redraw prompt+buffer after an
// async message interrupts typing. [P1-11]
CT.define('commands/line/logging-synchronous', [], function () {
  'use strict';
  return {
    id: 'line.logging-synchronous',
    modes: ['config-line'],
    syntax: 'logging synchronous',
    help: { logging: 'Modify message logging facilities', synchronous: 'Synchronized message output' },
    no: { syntax: 'logging synchronous' },
    render: {
      section: 'line',
      order: 30,
      lines: function (lineNode) { return lineNode.loggingSynchronous ? [' logging synchronous'] : []; }
    },
    examples: ['line console 0\n logging synchronous'],
    run: function (ctx) {
      ctx.config.lines[ctx.modeContext.line].loggingSynchronous = !ctx.negated;
      ctx.configChanged('config');
    }
  };
});
