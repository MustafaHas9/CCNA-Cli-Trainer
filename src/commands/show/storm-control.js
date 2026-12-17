// src/commands/show/storm-control.js — "show storm-control [broadcast|multicast|unicast]": thresholds per port (no traffic is generated, so current is 0). [P4-20]
CT.define('commands/show/storm-control', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var KINDS = ['broadcast', 'multicast', 'unicast'];
  var HELP = { show: 'Show running system information', 'storm-control': 'Show storm control information', broadcast: 'Show broadcast storm control', multicast: 'Show multicast storm control', unicast: 'Show unicast storm control' };

  function fmt(n) { return n.toFixed(2) + '%'; }

  function report(ctx, kinds) {
    var lines = ['Interface  Filter State   Upper        Lower        Current', '---------  -------------  -----------  -----------  ----------'];
    modelConfig.listInterfaceNames(ctx.profile).forEach(function (name) {
      var ifc = ctx.config.interfaces[name];
      if (!ifc || !ifc.storm) return;
      kinds.forEach(function (k) {
        var s = ifc.storm[k];
        if (!s) return;
        var state = ctx.lab.iface(name);
        var filter = state && state.protocol === 'up' ? 'Forwarding' : 'Link Down';
        lines.push(text.columns([ifname.short(name, ctx.profile), filter, fmt(s.level), fmt(s.lower === null ? s.level : s.lower), '0.00%'], [11, 15, 13, 13, 10]).replace(/\s+$/, ''));
      });
    });
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.storm-control', modes: ['user-exec', 'priv-exec'], altScope: { 'storm-control': { deviceKinds: ['switch'] } }, syntax: 'show storm-control', pipe: true, help: HELP, run: function (ctx) { report(ctx, KINDS); } },
    { id: 'show.storm-control.kind', modes: ['user-exec', 'priv-exec'], altScope: { 'storm-control': { deviceKinds: ['switch'] } }, syntax: 'show storm-control {broadcast|multicast|unicast}:kind', pipe: true, help: HELP, run: function (ctx) { report(ctx, [ctx.args.kind]); } }
  ];
});