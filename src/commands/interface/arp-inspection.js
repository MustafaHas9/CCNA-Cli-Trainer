// src/commands/interface/arp-inspection.js — "ip arp inspection trust": a port whose ARP packets are not checked. [P4-13]
CT.define('commands/interface/arp-inspection', [], function () {
  'use strict';

  var WIDE = { ifKinds: ['routed', 'svi', 'subif', 'loopback', 'l2'] };
  var L2 = { ifKinds: ['l2'] };

  return [{
    id: 'if.ip.arp.inspection.trust', modes: ['config-if', 'config-if-range'], scope: L2, altScope: { ip: WIDE }, syntax: 'ip arp inspection trust',
    help: { ip: 'Interface Internet Protocol config commands', arp: 'Configure ARP features', inspection: 'Configure ARP inspection', trust: 'Configure Trust state' },
    no: { syntax: 'ip arp inspection trust' },
    render: { section: 'interface', order: 62, lines: function (ifc) { return ifc.snoop && ifc.snoop.arpTrust ? [' ip arp inspection trust'] : []; } },
    examples: ['interface GigabitEthernet0/1\n ip arp inspection trust'], examplesOn: 'switch',
    run: function (ctx) {
      ctx.modeContext.interfaces.forEach(function (name) { var s = ctx.config.interfaces[name].snoop; if (s) s.arpTrust = !ctx.negated; });
      ctx.configChanged('config');
    }
  }];
});