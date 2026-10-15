// src/commands/global/interface.js — "interface <name>" and "interface range <list>": select what to configure. [P1-12, P2-05]
CT.define('commands/global/interface', [], function () {
  'use strict';
  return [
    {
      id: 'global.interface',
      modes: ['global-config'],
      syntax: 'interface <interface:if>',
      help: { interface: 'Select an interface to configure', '<interface:if>': 'Interface name' },
      run: function (ctx) {
        ctx.enterMode('config-if', { interfaces: [ctx.args.if] });
      }
    },
    {
      id: 'global.interface-range',
      modes: ['global-config'],
      scope: { deviceKinds: ['switch', 'router'] },
      syntax: 'interface range <ifrange:ports>',
      help: { range: 'interface range command', '<ifrange:ports>': 'Interface range' },
      run: function (ctx) {
        ctx.enterMode('config-if-range', { interfaces: ctx.args.ports });
      }
    }
  ];
});
