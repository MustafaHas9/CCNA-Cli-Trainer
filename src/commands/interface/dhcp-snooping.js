// src/commands/interface/dhcp-snooping.js — "ip dhcp snooping trust", "ip dhcp snooping limit rate N" on a switch port. [P4-13]
CT.define('commands/interface/dhcp-snooping', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var WIDE = { ifKinds: ['routed', 'svi', 'subif', 'loopback', 'l2'] };
  var L2 = { ifKinds: ['l2'] };
  var HELP = {
    ip: 'Interface Internet Protocol config commands', dhcp: 'Configure DHCP parameters for this interface', snooping: 'DHCP Snooping', trust: 'DHCP Snooping trust config',
    limit: 'DHCP Snooping limit', rate: 'DHCP Snooping rate limit', '<number(1-2048):pps>': 'packets per second'
  };

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { var s = ctx.config.interfaces[name].snoop; if (s) fn(s); });
    ctx.configChanged('config');
  }

  return [
    {
      id: 'if.ip.dhcp.snooping.trust', modes: MODES, scope: L2, altScope: { ip: WIDE, dhcp: L2 }, syntax: 'ip dhcp snooping trust', help: HELP, no: { syntax: 'ip dhcp snooping trust' },
      render: { section: 'interface', order: 60, lines: function (ifc) { return ifc.snoop && ifc.snoop.trust ? [' ip dhcp snooping trust'] : []; } },
      examples: ['interface GigabitEthernet0/1\n ip dhcp snooping trust'], examplesOn: 'switch',
      run: function (ctx) { each(ctx, function (s) { s.trust = !ctx.negated; }); }
    },
    {
      id: 'if.ip.dhcp.snooping.rate', modes: MODES, scope: L2, altScope: { ip: WIDE, dhcp: L2 }, syntax: 'ip dhcp snooping limit rate <number(1-2048):pps>', help: HELP, no: { syntax: 'ip dhcp snooping limit rate' },
      render: { section: 'interface', order: 61, lines: function (ifc) { return ifc.snoop && ifc.snoop.rate ? [' ip dhcp snooping limit rate ' + ifc.snoop.rate] : []; } },
      examples: ['interface FastEthernet0/2\n ip dhcp snooping limit rate 15'], examplesOn: 'switch',
      run: function (ctx) { each(ctx, function (s) { s.rate = ctx.negated ? null : ctx.args.pps; }); }
    }
  ];
});