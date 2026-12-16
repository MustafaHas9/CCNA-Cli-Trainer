// src/commands/interface/duplex.js — "duplex {auto|full|half}": interface duplex configuration. [P1-12]
CT.define('commands/interface/duplex', ['model/config'], function (modelConfig) {
  'use strict';
  return {
    id: 'if.duplex',
    modes: ['config-if', 'config-if-range'],
    scope: { ifKinds: ['routed', 'l2'] },
    syntax: 'duplex {auto|full|half}:duplex',
    help: {
      duplex: 'Configure duplex operation.',
      auto: 'Enable AUTO duplex configuration',
      full: 'Force full duplex operation',
      half: 'Force half-duplex operation'
    },
    no: { syntax: 'duplex' },
    // Router ports always render duplex, even "auto" (IOS-BEHAVIOR §13.1); switch ports only when
    // not auto (§13.2, profile.defaults.renderSpeedDuplexAuto).
    render: {
      section: 'interface',
      order: 60,
      lines: function (ifc, name, profile) {
        var typeDef = modelConfig.typeDefForName(name, profile);
        if (typeDef && typeDef.virtual || modelConfig.isSubinterface(name)) return [];
        if (ifc.duplex === 'auto' && !profile.defaults.renderSpeedDuplexAuto) return [];
        return [' duplex ' + ifc.duplex];
      }
    },
    examples: ['interface GigabitEthernet0/0\n duplex full'],
    run: function (ctx) {
      var duplex = ctx.negated ? 'auto' : ctx.args.duplex;
      ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].duplex = duplex; });
      ctx.configChanged('config');
    }
  };
});
