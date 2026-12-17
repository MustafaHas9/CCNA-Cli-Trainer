// src/commands/line/login.js — "login [local]": require the line's password, or a local username, at session start. [P1-11]
CT.define('commands/line/login', [], function () {
  'use strict';
  return {
    id: 'line.login',
    modes: ['config-line'],
    syntax: 'login [{local}:local]',
    help: { login: 'Enable password checking', local: 'Local password checking' },
    no: { syntax: 'login' },
    render: {
      section: 'line',
      order: 40,
      lines: function (lineNode) { return lineNode.loginLocal ? [' login local'] : (lineNode.login ? [' login'] : []); }
    },
    examples: ['line console 0\n login', 'line vty 0 4\n login local'],
    run: function (ctx) {
      var line = ctx.config.lines[ctx.modeContext.line];
      line.login = !ctx.negated;
      line.loginLocal = !ctx.negated && ctx.args.local !== undefined;
      ctx.configChanged('config');
    }
  };
});