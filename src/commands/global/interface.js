// src/commands/global/interface.js — "interface <name>": select (or create) an interface to configure. [P1-12]
CT.define('commands/global/interface', [], function () {
  'use strict';
  return {
    id: 'global.interface',
    modes: ['global-config'],
    syntax: 'interface <interface:if>',
    help: { interface: 'Select an interface to configure', '<interface:if>': 'Interface name' },
    run: function (ctx) {
      ctx.enterMode('config-if', { interfaces: [ctx.args.if] });
    }
  };
});
