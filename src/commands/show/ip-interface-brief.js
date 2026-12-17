// src/commands/show/ip-interface-brief.js — "show ip interface brief": one row per interface. [P1-12]
CT.define('commands/show/ip-interface-brief', ['util/text', 'model/config'], function (text, modelConfig) {
  'use strict';

  var WIDTHS = [23, 16, 4, 7, 22];

  function typeDefOf(name, profile) { return modelConfig.typeDefForName(name, profile); }

  function row(cells) { return text.columns(cells.slice(0, 5), WIDTHS) + cells[5] + ' '; }

  return {
    id: 'show.ip.interface.brief',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show ip interface brief',
    pipe: true,
    help: {
      ip: 'IP information',
      interface: 'IP interface status and configuration',
      brief: 'Brief summary of IP status and configuration'
    },
    run: function (ctx) {
      var lines = [row(['Interface', 'IP-Address', 'OK?', 'Method', 'Status', 'Protocol'])];
      modelConfig.interfaceNames(ctx.profile, ctx.config).forEach(function (name) {
        var ifc = ctx.config.interfaces[name];
        var derived = ctx.lab.iface(name);
        lines.push(row([
          name,
          ifc.ip ? ifc.ip.address : 'unassigned',
          'YES',
          ifc.dhcp && ifc.dhcp.client ? 'DHCP' : (ifc.ip ? (ifc.ip.method === 'DHCP' ? 'DHCP' : 'manual') : (typeDefOf(name, ctx.profile).kind === 'l2' ? 'manual' : 'unset')), // 2960 ports: "manual" [V]
          derived.status,
          derived.protocol
        ]));
      });
      ctx.out.lines(lines);
    }
  };
});
