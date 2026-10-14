// src/commands/global/enable-secret.js — "enable secret": the privileged-EXEC secret (type 5). [P1-11]
CT.define('commands/global/enable-secret', ['util/hash'], function (hash) {
  'use strict';
  return {
    id: 'global.enable-secret',
    modes: ['global-config'],
    syntax: 'enable secret [{0|5}:form] <line:value>',
    help: {
      enable: 'Modify enable password parameters',
      secret: 'Assign the privileged level secret',
      '0': 'Specifies an UNENCRYPTED password will follow',
      '5': 'Specifies an ENCRYPTED secret will follow',
      '<line:value>': "The UNENCRYPTED (cleartext) 'enable' secret"
    },
    no: { syntax: 'enable secret' },
    render: {
      section: 'enable',
      order: 10,
      lines: function (tree) { return tree.enable.secret ? ['enable secret 5 ' + tree.enable.secret] : []; }
    },
    examples: ['enable secret Cisco123'],
    run: function (ctx) {
      if (ctx.negated) { ctx.config.enable.secret = null; ctx.configChanged('config'); return; }
      var stored = ctx.args.form === '5' ? ctx.args.value : hash.pseudoMd5Crypt(ctx.args.value);
      ctx.config.enable.secret = stored;
      ctx.configChanged('config');
    }
  };
});
