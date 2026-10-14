// src/commands/global/enable-password.js — "enable password": the privileged-EXEC password. [P1-11]
CT.define('commands/global/enable-password', ['util/hash'], function (hash) {
  'use strict';
  return {
    id: 'global.enable-password',
    modes: ['global-config'],
    syntax: 'enable password [{0|7}:form] <line:value>',
    help: {
      enable: 'Modify enable password parameters',
      password: 'Assign the privileged level password',
      '0': 'Specifies an UNENCRYPTED password will follow',
      '7': 'Specifies a HIDDEN password will follow',
      '<line:value>': "The UNENCRYPTED (cleartext) 'enable' password"
    },
    no: { syntax: 'enable password' },
    render: {
      section: 'enable',
      order: 20,
      lines: function (tree) {
        if (!tree.enable.password) return [];
        return ['enable password ' + (tree.enable.passwordEncrypted ? '7 ' : '') + tree.enable.password];
      }
    },
    examples: ['enable password cisco'],
    run: function (ctx) {
      if (ctx.negated) { ctx.config.enable.password = null; ctx.config.enable.passwordEncrypted = false; ctx.configChanged('config'); return; }
      if (ctx.args.form === '7') {
        ctx.config.enable.password = ctx.args.value;
        ctx.config.enable.passwordEncrypted = true;
      } else if (ctx.config.service.passwordEncryption) {
        ctx.config.enable.password = hash.type7Encode(ctx.args.value);
        ctx.config.enable.passwordEncrypted = true;
      } else {
        ctx.config.enable.password = ctx.args.value;
        ctx.config.enable.passwordEncrypted = false;
      }
      ctx.configChanged('config');
    }
  };
});
