// src/commands/interface/nat.js — "ip nat {inside | outside}": mark which side of the NAT router a port is on. [P4-10]
CT.define('commands/interface/nat', [], function () {
  'use strict';

  return {
    id: 'if.ip.nat',
    modes: ['config-if', 'config-if-range'],
    scope: { ifKinds: ['routed', 'svi', 'subif', 'loopback'], routerOnly: true }, // the shared `ip` keyword, as in ip-address
    altScope: { nat: { ifKinds: ['routed', 'subif'], routerOnly: true } },
    syntax: 'ip nat {inside|outside}:side',
    help: {
      ip: 'Interface Internet Protocol config commands', nat: 'NAT interface commands',
      inside: 'Inside interface for address translation', outside: 'Outside interface for address translation'
    },
    no: { syntax: 'ip nat [{inside|outside}:side]' },
    render: { section: 'interface', order: 43, lines: function (ifc) { return ifc.nat ? [' ip nat ' + ifc.nat] : []; } },
    examples: ['interface GigabitEthernet0/0\n ip nat inside\ninterface GigabitEthernet0/1\n ip nat outside'],
    run: function (ctx) {
      ctx.modeContext.interfaces.forEach(function (name) {
        var ifc = ctx.config.interfaces[name];
        if (!('nat' in ifc)) return;
        ifc.nat = ctx.negated ? null : ctx.args.side;
      });
      ctx.configChanged('config');
    }
  };
});
