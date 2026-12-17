// src/commands/interface/dhcp.js — "ip address dhcp" (client) and "ip helper-address" (relay). [P4-11]
CT.define('commands/interface/dhcp', [], function () {
  'use strict';

  var ROUTED = { ifKinds: ['routed', 'svi', 'subif'], needL3For: ['svi'] };
  var IP = { ip: 'Interface Internet Protocol config commands' };

  return [
    {
      id: 'if.ip-address.dhcp', modes: ['config-if'], scope: { ifKinds: ['routed', 'svi', 'subif', 'loopback'] }, altScope: { dhcp: ROUTED },
      syntax: 'ip address dhcp',
      help: Object.assign({ address: 'Set the IP address of an interface', dhcp: 'IP Address negotiated via DHCP' }, IP),
      no: { syntax: 'ip address dhcp' },
      examples: ['interface GigabitEthernet0/0\n ip address dhcp'],
      run: function (ctx) {
        ctx.modeContext.interfaces.forEach(function (name) {
          var ifc = ctx.config.interfaces[name];
          if (!ifc.dhcp) return;
          ifc.dhcp.client = !ctx.negated;
          ifc.ip = null;
        });
        ctx.configChanged('config');
      }
    },
    {
      id: 'if.ip.helper-address', modes: ['config-if', 'config-if-range'], scope: { ifKinds: ['routed', 'svi', 'subif', 'loopback'], needL3For: ['svi'] }, altScope: { 'helper-address': ROUTED },
      syntax: 'ip helper-address <ipv4:server>',
      help: Object.assign({ 'helper-address': 'Specify a destination address for UDP broadcasts', '<ipv4:server>': 'IP destination address' }, IP),
      no: { syntax: 'ip helper-address <ipv4:server>' },
      render: {
        section: 'interface',
        order: 44,
        lines: function (ifc) { return ifc.dhcp ? ifc.dhcp.helpers.map(function (h) { return ' ip helper-address ' + h; }) : []; }
      },
      examples: ['interface GigabitEthernet0/0\n ip helper-address 10.0.0.1'],
      run: function (ctx) {
        ctx.modeContext.interfaces.forEach(function (name) {
          var ifc = ctx.config.interfaces[name];
          if (!ifc.dhcp) return;
          ifc.dhcp.helpers = ifc.dhcp.helpers.filter(function (h) { return h !== ctx.args.server; });
          if (!ctx.negated) ifc.dhcp.helpers.push(ctx.args.server);
        });
        ctx.configChanged('config');
      }
    }
  ];
});
