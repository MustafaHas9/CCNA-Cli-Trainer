// src/commands/line/password.js — "password": the line's own access password. [P1-11]
CT.define('commands/line/password', ['util/hash'], function (hash) {
  'use strict';

  function lineOf(ctx) { return ctx.config.lines[ctx.modeContext.line]; }

  return {
    id: 'line.password',
    modes: ['config-line'],
    syntax: 'password [{0|7}:form] <line:value>',
    help: {
      password: 'Set a password',
      '0': 'Specifies an UNENCRYPTED password will follow',
      '7': 'Specifies a HIDDEN password will follow',
      '<line:value>': 'The UNENCRYPTED (cleartext) line password'
    },
    no: { syntax: 'password' },
    render: {
      section: 'line',
      order: 20,
      lines: function (lineNode) {
        if (!lineNode.password) return [];
        return [' password ' + (lineNode.passwordEncrypted ? '7 ' : '') + lineNode.password];
      }
    },
    run: function (ctx) {
      var line = lineOf(ctx);
      if (ctx.negated) { line.password = null; line.passwordEncrypted = false; ctx.configChanged('config'); return; }
      if (ctx.args.form === '7') {
        line.password = ctx.args.value;
        line.passwordEncrypted = true;
      } else if (ctx.config.service.passwordEncryption) {
        line.password = hash.type7Encode(ctx.args.value);
        line.passwordEncrypted = true;
      } else {
        line.password = ctx.args.value;
        line.passwordEncrypted = false;
      }
      ctx.configChanged('config');
    }
  };
});
