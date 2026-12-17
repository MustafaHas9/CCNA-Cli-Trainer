// src/commands/show/mac-address-table.js — "show mac address-table [address H.H.H | interface IF]" (IOS-BEHAVIOR §14.9). [P2-09]
CT.define('commands/show/mac-address-table', ['util/text', 'model/ifname'], function (text, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  // Only "mac" is switch-only: "show" itself must stay visible on a router.
  var ALT_SCOPE = { mac: { deviceKinds: ['switch'] } };
  var HELP = {
    mac: 'MAC configuration', 'address-table': 'MAC forwarding table', address: 'address keyword',
    interface: 'interface keyword', '<mac:mac>': '48 bit mac address', '<interface:if>': 'Interface name'
  };

  function render(ctx, keep) {
    var lines = [
      '          Mac Address Table',
      '-------------------------------------------',
      '',
      'Vlan    Mac Address       Type        Ports',
      '----    -----------       --------    -----',
      ''
    ];
    ctx.lab.macTable().filter(keep).forEach(function (e) {
      lines.push(text.padLeft(e.vlan, 4) + '    ' + text.padRight(e.mac, 18) + text.padRight(e.static ? 'STATIC' : 'DYNAMIC', 12) + ifname.short(e.port, ctx.profile));
    });
    ctx.out.lines(lines);
  }

  function spec(id, syntax, run) {
    return { id: id, modes: MODES, altScope: ALT_SCOPE, syntax: syntax, pipe: true, help: HELP, run: run };
  }

  return [
    spec('show.mac.address-table', 'show mac address-table', function (ctx) { render(ctx, function () { return true; }); }),
    spec('show.mac.address-table.address', 'show mac address-table address <mac:mac>', function (ctx) {
      render(ctx, function (e) { return e.mac === ctx.args.mac; });
    }),
    spec('show.mac.address-table.interface', 'show mac address-table interface <interface:if>', function (ctx) {
      render(ctx, function (e) { return e.port === ctx.args.if; });
    })
  ];
});
