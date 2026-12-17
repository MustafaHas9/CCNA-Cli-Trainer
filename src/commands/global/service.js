// src/commands/global/service.js — "service password-encryption": type-7 encode existing passwords. [P1-11]
CT.define('commands/global/service', ['util/hash'], function (hash) {
  'use strict';

  function encryptAll(tree) {
    if (tree.enable.password && !tree.enable.passwordEncrypted) {
      tree.enable.password = hash.type7Encode(tree.enable.password);
      tree.enable.passwordEncrypted = true;
    }
    (tree.users || []).forEach(function (u) {
      if (u.kind === 'password' && u.enc === 0) { u.value = hash.type7Encode(u.value); u.enc = 7; }
    });
    Object.keys(tree.lines).forEach(function (key) {
      var line = tree.lines[key];
      if (line.password && !line.passwordEncrypted) {
        line.password = hash.type7Encode(line.password);
        line.passwordEncrypted = true;
      }
    });
  }

  return {
    id: 'global.service.password-encryption',
    modes: ['global-config'],
    syntax: 'service password-encryption',
    help: { service: 'Modify use of network based services', 'password-encryption': 'Encrypt system passwords' },
    no: { syntax: 'service password-encryption' },
    render: {
      section: 'service',
      order: 20,
      // Factory default omits this line entirely (matches the already-verified P1-10 factory
      // transcript); only an explicit "on" is rendered. "no service password-encryption" is
      // real IOS syntax but not something this trainer needs to print back.
      lines: function (tree) { return tree.service.passwordEncryption ? ['service password-encryption'] : []; }
    },
    examples: ['service password-encryption'],
    run: function (ctx) {
      ctx.config.service.passwordEncryption = !ctx.negated;
      if (!ctx.negated) encryptAll(ctx.config);
      ctx.configChanged('config');
    }
  };
});
