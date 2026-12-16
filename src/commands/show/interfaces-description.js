// src/commands/show/interfaces-description.js — "show interfaces description": one row per interface. [P1-12]
CT.define('commands/show/interfaces-description', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var WIDTHS = [31, 15, 9];

  function statusLabel(status) { return status === 'administratively down' ? 'admin down' : status; }

  return {
    id: 'show.interfaces.description',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show interfaces description',
    pipe: true,
    help: { description: 'Show interface description' },
    run: function (ctx) {
      var lines = [text.columns(['Interface', 'Status', 'Protocol'], WIDTHS) + 'Description'];
      modelConfig.interfaceNames(ctx.profile, ctx.config).forEach(function (name) {
        var ifc = ctx.config.interfaces[name];
        var derived = ctx.lab.iface(name);
        var row = text.columns([ifname.short(name, ctx.profile), statusLabel(derived.status), derived.protocol], WIDTHS);
        row += ifc.description || '';
        lines.push(row);
      });
      ctx.out.lines(lines);
    }
  };
});
