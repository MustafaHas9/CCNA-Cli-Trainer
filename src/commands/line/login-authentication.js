// src/commands/line/login-authentication.js — "login authentication <list>": use an AAA method list on a line. [P4-21]
CT.define('commands/line/login-authentication', [], function () {
  'use strict';
  return {
    id: 'line.login.authentication',
    modes: ['config-line'],
    syntax: 'login authentication <word:list>',
    help: { login: 'Enable password checking', authentication: 'Authentication parameters', '<word:list>': 'Use an authentication list with this name' },
    no: { syntax: 'login authentication' },
    render: { section: 'line', order: 41, lines: function (lineNode) { return lineNode.loginAuth ? [' login authentication ' + lineNode.loginAuth] : []; } },
    examples: ['aaa new-model\naaa authentication login CONSOLE local\nline console 0\n login authentication CONSOLE'],
    run: function (ctx) {
      var line = ctx.config.lines[ctx.modeContext.line];
      line.loginAuth = ctx.negated ? null : ctx.args.list;
      ctx.configChanged('config');
    }
  };
});