// src/commands/interface/speed.js — "speed {10|100|1000|auto}": interface speed configuration. [P1-12]
CT.define('commands/interface/speed', ['model/config'], function (modelConfig) {
  'use strict';
  return {
    id: 'if.speed',
    modes: ['config-if'],
    syntax: 'speed {10|100|1000|auto}:speed',
    help: {
      speed: 'Configure speed operation.',
      '10': 'Force 10 Mbps operation',
      '100': 'Force 100 Mbps operation',
      '1000': 'Force 1000 Mbps operation',
      auto: 'Enable AUTO speed configuration'
    },
    no: { syntax: 'speed' },
    // Router physical ports always render speed, even "auto" (IOS-BEHAVIOR §13.1's factory-default
    // dump); virtual interfaces (Vlan1) have no physical speed/duplex at all.
    render: {
      section: 'interface',
      order: 62,
      lines: function (ifc, name, profile) {
        var typeDef = modelConfig.typeDefForName(name, profile);
        return typeDef && typeDef.virtual ? [] : [' speed ' + ifc.speed];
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
