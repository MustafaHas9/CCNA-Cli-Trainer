// src/commands/interface/duplex.js — "duplex {auto|full|half}": interface duplex configuration. [P1-12]
CT.define('commands/interface/duplex', ['model/config'], function (modelConfig) {
  'use strict';
  return {
    id: 'if.duplex',
    modes: ['config-if'],
    syntax: 'duplex {auto|full|half}:duplex',
    help: {
      duplex: 'Configure duplex operation.',
      auto: 'Enable AUTO duplex configuration',
      full: 'Force full duplex operation',
      half: 'Force half-duplex operation'
    },
    no: { syntax: 'duplex' },
    // Router physical ports always render duplex, even "auto" (IOS-BEHAVIOR §13.1's factory-default
    // dump); virtual interfaces (Vlan1) have no physical speed/duplex at all.
    render: {
      section: 'interface',
      order: 60,
      lines: function (ifc, name, profile) {
        var typeDef = modelConfig.typeDefForName(name, profile);
        return typeDef && typeDef.virtual ? [] : [' duplex ' + ifc.duplex];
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
