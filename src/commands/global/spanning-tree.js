// src/commands/global/spanning-tree.js — spanning-tree mode, bridge priority and root primary/secondary. [P4-06]
CT.define('commands/global/spanning-tree', ['model/vlan'], function (vlan) {
  'use strict';

  var SWITCH = { deviceKinds: ['switch'] };
  var BASE = { 'spanning-tree': 'Spanning Tree Subsystem' };
  function help(extra) { return Object.assign({}, BASE, extra); }
  var VLAN_HELP = { vlan: 'VLAN Switch Spanning Tree', '<word:vlans>': 'vlan range, example: 1,3-5,7,9-11' };

  // Running-config lines: one "priority" line per value, listing its VLANs together.
  function lines(tree) {
    if (!tree.stp) return [];
    var out = ['spanning-tree mode ' + tree.stp.mode];
    if (tree.stp.loopguardDefault) out.push('spanning-tree loopguard default');
    if (tree.stp.portfastDefault) out.push('spanning-tree portfast default');
    if (tree.stp.bpdufilterDefault) out.push('spanning-tree portfast bpdufilter default');
    if (tree.stp.bpduguardDefault) out.push('spanning-tree portfast bpduguard default');
    out.push('spanning-tree extend system-id');
    var byValue = {};
    Object.keys(tree.stp.priority).map(Number).sort(function (a, b) { return a - b; }).forEach(function (v) {
      var value = tree.stp.priority[v];
      (byValue[value] || (byValue[value] = [])).push(v);
    });
    Object.keys(byValue).forEach(function (value) {
      out.push('spanning-tree vlan ' + vlan.formatList(byValue[value]) + ' priority ' + value);
    });
    return out;
  }

  function vlans(ctx) {
    var list = vlan.parseList(ctx.args.vlans);
    if (!list) ctx.out.print("% Invalid input detected at '^' marker.");
    return list;
  }

  return [
    {
      id: 'global.spanning-tree.mode', modes: ['global-config'],
      syntax: 'spanning-tree mode {pvst|rapid-pvst}:mode',
      help: help({ mode: 'Spanning tree operating mode', pvst: 'Per-Vlan spanning tree mode', 'rapid-pvst': 'Per-Vlan rapid spanning tree mode' }),
      no: { syntax: 'spanning-tree mode' },
      render: { section: 'stp', order: 10, lines: lines },
      examples: ['spanning-tree mode rapid-pvst', 'spanning-tree vlan 1 priority 4096'],
      examplesOn: 'switch',
      run: function (ctx) {
        if (!ctx.config.stp) return; // a router only ever replays its fixed template line
        ctx.config.stp.mode = ctx.negated ? 'pvst' : ctx.args.mode;
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.spanning-tree.priority', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree vlan <word:vlans> priority <number(0-61440):priority>',
      help: help(Object.assign({ priority: 'Set the bridge priority for the spanning tree', '<number(0-61440):priority>': 'bridge priority in increments of 4096' }, VLAN_HELP)),
      no: { syntax: 'spanning-tree vlan <word:vlans> priority' },
      run: function (ctx) {
        var list = vlans(ctx);
        if (!list) return;
        if (!ctx.negated && ctx.args.priority % 4096 !== 0) {
          ctx.out.print('% Bridge Priority must be in increments of 4096.');
          ctx.out.print('% Allowed values are: ');
          ctx.out.print('  0     4096  8192  12288 16384 20480 24576 28672');
          ctx.out.print('  32768 36864 40960 45056 49152 53248 57344 61440');
          return;
        }
        list.forEach(function (v) {
          if (ctx.negated) delete ctx.config.stp.priority[v];
          else ctx.config.stp.priority[v] = ctx.args.priority;
        });
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.spanning-tree.root', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree vlan <word:vlans> root {primary|secondary}:which',
      help: help(Object.assign({ root: 'Configure switch as root', primary: 'Configure this switch as primary root for this spanning tree', secondary: 'Configure switch as secondary root' }, VLAN_HELP)),
      run: function (ctx) {
        var list = vlans(ctx);
        if (!list) return;
        list.forEach(function (v) {
          var value = 28672;
          if (ctx.args.which === 'primary') {
            var tree = ctx.lab.stpInstance(v);
            var current = tree ? tree.root.priority - v : 32768;
            value = current > 24576 || (tree && tree.isRoot) ? 24576 : Math.max(0, current - 4096);
          }
          ctx.config.stp.priority[v] = value;
        });
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.spanning-tree.portfast.default', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree portfast default',
      help: help({ portfast: 'Spanning tree portfast options', default: 'Enable portfast by default on all access ports' }),
      no: { syntax: 'spanning-tree portfast default' },
      examples: ['spanning-tree portfast default'], examplesOn: 'switch',
      run: function (ctx) { ctx.config.stp.portfastDefault = !ctx.negated; ctx.configChanged('config'); }
    },
    {
      id: 'global.spanning-tree.portfast.bpduguard', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree portfast bpduguard default',
      help: help({ portfast: 'Spanning tree portfast options', bpduguard: 'Enable portfast bpdu guard', default: 'Enable bpdu guard by default on all portfast ports' }),
      no: { syntax: 'spanning-tree portfast bpduguard default' },
      examples: ['spanning-tree portfast bpduguard default'], examplesOn: 'switch',
      run: function (ctx) { ctx.config.stp.bpduguardDefault = !ctx.negated; ctx.configChanged('config'); }
    },
    {
      id: 'global.spanning-tree.portfast.bpdufilter', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree portfast bpdufilter default',
      help: help({ portfast: 'Spanning tree portfast options', bpdufilter: 'Enable portfast bpdu filter on this switch', default: 'Enable bpdu filter by default on all portfast ports' }),
      no: { syntax: 'spanning-tree portfast bpdufilter default' },
      examples: ['spanning-tree portfast bpdufilter default'], examplesOn: 'switch',
      run: function (ctx) { ctx.config.stp.bpdufilterDefault = !ctx.negated; ctx.configChanged('config'); }
    },
    {
      id: 'global.spanning-tree.loopguard.default', modes: ['global-config'], scope: SWITCH,
      syntax: 'spanning-tree loopguard default',
      help: help({ loopguard: 'Spanning tree loopguard options', default: 'Enable loopguard by default on all ports' }),
      no: { syntax: 'spanning-tree loopguard default' },
      examples: ['spanning-tree loopguard default'], examplesOn: 'switch',
      run: function (ctx) { ctx.config.stp.loopguardDefault = !ctx.negated; ctx.configChanged('config'); }
    }
  ];
});
