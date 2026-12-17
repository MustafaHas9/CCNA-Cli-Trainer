// src/commands/show/spanning-tree-guards.js — "show spanning-tree inconsistentports" and "show spanning-tree summary". [P4-20]
CT.define('commands/show/spanning-tree-guards', ['util/text'], function (text) {
  'use strict';

  var ALT = { 'spanning-tree': { deviceKinds: ['switch'] } };
  var HELP = { show: 'Show running system information', 'spanning-tree': 'Spanning tree topology', inconsistentports: 'Show inconsistent ports', summary: 'Summary of port states' };
  var MODES = ['user-exec', 'priv-exec'];

  function vname(v) { return 'VLAN' + ('000' + v).slice(-4); }
  function state(on) { return on ? 'enabled' : 'disabled'; }

  // "VLAN0001-VLAN0003, VLAN0010" for the ids a switch is root of.
  function ranges(ids) {
    var parts = [];
    var i = 0;
    while (i < ids.length) {
      var j = i;
      while (j + 1 < ids.length && ids[j + 1] === ids[j] + 1) j++;
      parts.push(j > i ? vname(ids[i]) + '-' + vname(ids[j]) : vname(ids[i]));
      i = j + 1;
    }
    return parts.join(', ');
  }

  function inconsistent(ctx) {
    var lines = ['Name                 Interface              Inconsistency', '-------------------- ---------------------- ------------------'];
    var count = 0;
    ctx.lab.stpVlans().forEach(function (v) {
      var tree = ctx.lab.stpInstance(v);
      tree.ports.forEach(function (p) {
        if (!p.inconsistent) return;
        count++;
        lines.push(text.columns([vname(v), p.name, 'Root Inconsistent'], [21, 23, 18]).replace(/\s+$/, ''));
      });
    });
    lines.push('', 'Number of inconsistent ports (segment) in the system : ' + count);
    ctx.out.lines(lines);
  }

  function summary(ctx) {
    var stp = ctx.config.stp;
    var vlans = ctx.lab.stpVlans();
    var roots = [];
    var rows = [];
    var total = { blocking: 0, forwarding: 0, active: 0 };
    vlans.forEach(function (v) {
      var tree = ctx.lab.stpInstance(v);
      if (!tree) return;
      if (tree.isRoot) roots.push(v);
      var blocking = tree.ports.filter(function (p) { return p.role === 'Altn' || !!p.inconsistent; }).length;
      var forwarding = tree.ports.length - blocking;
      total.blocking += blocking; total.forwarding += forwarding; total.active += tree.ports.length;
      rows.push([vname(v), blocking, forwarding, tree.ports.length]);
    });
    var lines = ['Switch is in ' + stp.mode + ' mode'];
    if (roots.length) lines.push('Root bridge for: ' + ranges(roots));
    lines.push('Extended system ID           is enabled',
      'Portfast Default             is ' + state(stp.portfastDefault),
      'PortFast BPDU Guard Default  is ' + state(stp.bpduguardDefault),
      'Portfast BPDU Filter Default is ' + state(stp.bpdufilterDefault),
      'Loopguard Default            is ' + state(stp.loopguardDefault),
      'EtherChannel misconfig guard is enabled',
      'UplinkFast                   is disabled',
      'BackboneFast                 is disabled',
      'Configured Pathcost method used is short', '',
      'Name                   Blocking Listening Learning Forwarding STP Active',
      '---------------------- -------- --------- -------- ---------- ----------');
    function pad(n, w) { var s = String(n); return new Array(Math.max(0, w - s.length) + 1).join(' ') + s; }
    rows.forEach(function (r) { lines.push(r[0] + new Array(23 - r[0].length + 1).join(' ') + pad(r[1], 8).slice(1) + pad(0, 10) + pad(0, 9) + pad(r[2], 11) + pad(r[3], 11)); });
    lines.push('---------------------- -------- --------- -------- ---------- ----------');
    var label = rows.length + (rows.length === 1 ? ' vlan' : ' vlans');
    lines.push(label + new Array(23 - label.length + 1).join(' ') + pad(total.blocking, 8).slice(1) + pad(0, 10) + pad(0, 9) + pad(total.forwarding, 11) + pad(total.active, 11));
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.spanning-tree.inconsistentports', modes: MODES, altScope: ALT, syntax: 'show spanning-tree inconsistentports', pipe: true, help: HELP, run: inconsistent },
    { id: 'show.spanning-tree.summary', modes: MODES, altScope: ALT, syntax: 'show spanning-tree summary', pipe: true, help: HELP, run: summary }
  ];
});