// src/commands/interface/speed.js — "speed {10|100|1000|auto}": interface speed configuration. [P1-12]
CT.define('commands/interface/speed', ['model/config'], function (modelConfig) {
  'use strict';
  return {
    id: 'if.speed',
    modes: ['config-if', 'config-if-range'],
    scope: { ifKinds: ['routed', 'l2'] },
    altScope: { '1000': { ifKinds: ['routed', 'l2'], ifSpeeds: [1000] } },
    syntax: 'speed {10|100|1000|auto}:speed',
    help: {
      speed: 'Configure speed operation.',
      '10': 'Force 10 Mbps operation',
      '100': 'Force 100 Mbps operation',
      '1000': 'Force 1000 Mbps operation',
      auto: 'Enable AUTO speed configuration'
    },
    no: { syntax: 'speed' },
    // Router ports always render speed, even "auto" (IOS-BEHAVIOR §13.1); switch ports only when
    // not auto (§13.2, profile.defaults.renderSpeedDuplexAuto).
    render: {
      section: 'interface',
      order: 62,
      lines: function (ifc, name, profile) {
        var typeDef = modelConfig.typeDefForName(name, profile);
        if (typeDef && typeDef.virtual || modelConfig.isSubinterface(name)) return [];
        if (ifc.speed === 'auto' && !profile.defaults.renderSpeedDuplexAuto) return [];
        return [' speed ' + ifc.speed];
      }
    },
    examples: ['interface GigabitEthernet0/0\n speed 100'],
    run: function (ctx) {
      var speed = ctx.negated ? 'auto' : ctx.args.speed;
      ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].speed = speed; });
      ctx.configChanged('config');
    }
  };
});
