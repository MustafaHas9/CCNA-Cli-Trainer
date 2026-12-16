// src/commands/global/interface.js — "interface <name>" and "interface range <list>": select what to configure. [P1-12, P2-05]
CT.define('commands/global/interface', ['model/config'], function (modelConfig) {
  'use strict';
  return [
    {
      id: 'global.interface',
      modes: ['global-config'],
      syntax: 'interface <interface:if>',
      help: { interface: 'Select an interface to configure', '<interface:if>': 'Interface name' },
      no: { syntax: 'interface <interface:if>' },
      run: function (ctx) {
        var name = ctx.args.if;
        var sub = modelConfig.isSubinterface(name);
        if (ctx.negated) {
          if (!sub) { ctx.out.print('% Removal of physical interfaces is not permitted'); return; }
          delete ctx.config.interfaces[name];
          ctx.configChanged('config');
          return;
        }
        var context = { interfaces: [name] };
        if (sub) {
          if (!ctx.config.interfaces[name]) {
            ctx.config.interfaces[name] = modelConfig.defaultSubinterfaceConfig();
            ctx.configChanged('config');
          }
          context.promptSuffix = '(config-subif)#';
        }
        ctx.enterMode('config-if', context);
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
