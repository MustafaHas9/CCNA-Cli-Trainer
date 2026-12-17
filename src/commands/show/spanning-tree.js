// src/commands/show/spanning-tree.js — "show spanning-tree [vlan <id>]". [P4-06]
CT.define('commands/show/spanning-tree', ['util/text', 'util/mac', 'model/ifname'], function (text, mac, ifname) {
  'use strict';

  var TIMERS = 'Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec';
  var INDENT = '             ';

  function block(ctx, v, tree) {
    var lines = ['VLAN' + ('000' + v).slice(-4),
      '  Spanning tree enabled protocol ' + (ctx.config.stp.mode === 'rapid-pvst' ? 'rstp' : 'ieee'),
      '  Root ID    Priority    ' + tree.root.priority,
      INDENT + 'Address     ' + tree.root.mac];
    if (tree.isRoot) lines.push(INDENT + 'This bridge is the root');
    else {
      var port = tree.ports.filter(function (p) { return p.name === tree.rootPort; })[0];
      lines.push(INDENT + 'Cost        ' + tree.cost);
      lines.push(INDENT + 'Port        ' + port.number + ' (' + port.name + ')');
    }
    lines.push(INDENT + TIMERS, '',
      '  Bridge ID  Priority    ' + tree.priority + '  (priority ' + tree.configured + ' sys-id-ext ' + v + ')',
      INDENT + 'Address     ' + tree.mac,
      INDENT + TIMERS,
      INDENT + 'Aging Time  300 sec', '',
      'Interface           Role Sts Cost      Prio.Nbr Type',
      '------------------- ---- --- --------- -------- --------------------------------');
    tree.ports.forEach(function (p) {
      var type = (p.half ? 'Shr' : 'P2p') + (p.edge ? ' Edge' : '') + (p.inconsistent ? ' *ROOT_Inc' : '');
      lines.push(text.columns([ifname.short(p.name, ctx.profile), p.role, p.inconsistent ? 'BKN*' : p.role === 'Altn' ? 'BLK' : 'FWD', String(p.cost), p.priority + '.' + p.number], [20, 5, 4, 10, 9]) + type);
    });
    return lines.concat(['']);
  }

  return {
    id: 'show.spanning-tree',
    modes: ['user-exec', 'priv-exec'],
    altScope: { 'spanning-tree': { deviceKinds: ['switch'] } },
    syntax: 'show spanning-tree [vlan <number(1-4094):id>]',
    pipe: true,
    help: { 'spanning-tree': 'Spanning tree topology', vlan: 'VLAN Switch Spanning Trees', '<number(1-4094):id>': 'vlan range, example: 1,3-5,7,9-11' },
    run: function (ctx) {
      var wanted = ctx.args.id;
      var list = wanted === undefined ? ctx.lab.stpVlans() : [wanted];
      var lines = [];
      list.forEach(function (v) {
        var tree = ctx.lab.stpInstance(v);
        if (tree) lines = lines.concat(block(ctx, v, tree));
      });
      if (!lines.length) {
        ctx.out.print(wanted === undefined ? 'No spanning tree instance exists.' : 'Spanning tree instance(s) for vlan ' + wanted + ' does not exist.');
        return;
      }
      ctx.out.lines(lines);
    }
  };
});
