// src/commands/line/login.js — "login": require the line's password at session start. [P1-11]
CT.define('commands/line/login', [], function () {
  'use strict';
  return {
    id: 'line.login',
    modes: ['config-line'],
    syntax: 'login',
    help: { login: 'Enable password checking' },
    no: { syntax: 'login' },
    render: {
      section: 'line',
      order: 40,
      lines: function (lineNode) { return lineNode.login ? [' login'] : []; }
    },
    examples: ['line console 0\n login'],
    run: function (ctx) {
      ctx.config.lines[ctx.modeContext.line].login = !ctx.negated;
      ctx.configChanged('config');
    }
  };
});
