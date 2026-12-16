// src/commands/interface/encapsulation.js — "encapsulation dot1q <vlan> [native]" on a router subinterface. [P4-05]
CT.define('commands/interface/encapsulation', ['model/config'], function (modelConfig) {
  'use strict';

  return {
    id: 'if.encapsulation',
    modes: ['config-if'],
    scope: { ifKinds: ['subif'] },
    syntax: 'encapsulation dot1q <number(1-4094):vlan> [{native}:native]',
    help: {
      encapsulation: 'Set encapsulation type for an interface',
      dot1q: 'IEEE 802.1Q Virtual LAN',
      '<number(1-4094):vlan>': 'IEEE 802.1Q VLAN ID',
      native: 'Make this as native vlan'
    },
    no: { syntax: 'encapsulation' },
    render: {
      section: 'interface',
      order: 30,
      lines: function (ifc) {
        var e = ifc.encapsulation;
        return e ? [' encapsulation dot1Q ' + e.vlan + (e.native ? ' native' : '')] : [];
      }
    },
    examples: ['interface GigabitEthernet0/0.10\n encapsulation dot1q 10\n ip address 192.168.10.1 255.255.255.0'],
    run: function (ctx) {
      var name = ctx.modeContext.interfaces[0];
      var ifc = ctx.config.interfaces[name];
      if (ctx.negated) {
        ifc.encapsulation = null;
        ifc.ip = null;
        ctx.configChanged('config');
        return;
      }
      var taken = Object.keys(ctx.config.interfaces).filter(function (other) {
        var e = ctx.config.interfaces[other].encapsulation;
        return other !== name && modelConfig.parentOf(other) === modelConfig.parentOf(name) && e && e.vlan === ctx.args.vlan;
      })[0];
      if (taken) { ctx.out.print('%VLAN ' + ctx.args.vlan + ' is already assigned to ' + taken); return; }
      ifc.encapsulation = { vlan: ctx.args.vlan, native: !!ctx.args.native };
      ctx.configChanged('config');
    }
  };
});
