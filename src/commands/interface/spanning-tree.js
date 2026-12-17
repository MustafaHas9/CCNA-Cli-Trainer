// src/commands/interface/spanning-tree.js — per-port cost, priority and PortFast. [P4-06]
CT.define('commands/interface/spanning-tree', ['model/config'], function (modelConfig) {
  'use strict';

  var BASE = { 'spanning-tree': 'Spanning Tree Subsystem' };

  function spec(id, syntax, help, noSyntax, order, line, example, run) {
    return {
      id: id, modes: ['config-if', 'config-if-range'], scope: { ifKinds: ['l2', 'pchan'] }, syntax: syntax,
      help: Object.assign({}, BASE, help), no: { syntax: noSyntax },
      render: { section: 'interface', order: order, lines: function (ifc) { return ifc.stp ? line(ifc.stp) : []; } },
      examples: [example], examplesOn: 'switch', run: run
    };
  }

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) {
      fn(ctx.config.interfaces[name].stp, name);
      if (modelConfig.isPortChannel(name)) modelConfig.syncChannelMembers(ctx.config, name);
    });
    ctx.configChanged('config');
  }

  return [
    spec('if.spanning-tree.port-priority', 'spanning-tree port-priority <number(0-240):priority>',
      { 'port-priority': 'Change an interface\'s spanning tree port priority', '<number(0-240):priority>': 'port priority in increments of 16' },
      'spanning-tree port-priority', 25,
      function (s) { return s.priority === 128 ? [] : [' spanning-tree port-priority ' + s.priority]; },
      'interface GigabitEthernet0/1\n spanning-tree port-priority 64',
      function (ctx) {
        if (!ctx.negated && ctx.args.priority % 16 !== 0) { ctx.out.print('% Port Priority in increments of 16 is required'); return; }
        each(ctx, function (s) { s.priority = ctx.negated ? 128 : ctx.args.priority; });
      }),

    spec('if.spanning-tree.cost', 'spanning-tree cost <number(1-200000000):cost>',
      { cost: 'Change an interface\'s spanning tree port path cost', '<number(1-200000000):cost>': 'port path cost' },
      'spanning-tree cost', 26,
      function (s) { return s.cost === null ? [] : [' spanning-tree cost ' + s.cost]; },
      'interface GigabitEthernet0/1\n spanning-tree cost 10',
      function (ctx) { each(ctx, function (s) { s.cost = ctx.negated ? null : ctx.args.cost; }); }),

    spec('if.spanning-tree.portfast', 'spanning-tree portfast',
      { portfast: 'Enable an interface to move directly to forwarding on link up' },
      'spanning-tree portfast', 27,
      function (s) { return s.portfast ? [' spanning-tree portfast'] : []; },
      'interface FastEthernet0/2\n spanning-tree portfast',
      function (ctx) {
        if (!ctx.negated) {
          ctx.modeContext.interfaces.forEach(function (name) {
            ctx.out.print('%Warning: portfast should only be enabled on ports connected to a single');
            ctx.out.print(' host. Connecting hubs, concentrators, switches, bridges, etc... to this');
            ctx.out.print(' interface  when portfast is enabled, can cause temporary bridging loops.');
            ctx.out.print(' Use with CAUTION');
            ctx.out.print('');
            ctx.out.print('%Portfast has been configured on ' + name + ' but will only');
            ctx.out.print(' have effect when the interface is in a non-trunking mode.');
          });
        }
        each(ctx, function (s) { s.portfast = !ctx.negated; });
      }),

    spec('if.spanning-tree.bpduguard', 'spanning-tree bpduguard {enable|disable}:how',
      { bpduguard: 'Don\'t accept BPDUs on this interface', enable: 'Enable BPDU guard for this interface', disable: 'Disable BPDU guard for this interface' },
      'spanning-tree bpduguard', 28,
      function (s) { return s.bpduguard === null || s.bpduguard === undefined ? [] : [' spanning-tree bpduguard ' + (s.bpduguard ? 'enable' : 'disable')]; },
      'interface FastEthernet0/2\n spanning-tree bpduguard enable',
      function (ctx) { each(ctx, function (s) { s.bpduguard = ctx.negated ? null : ctx.args.how === 'enable'; }); }),

    spec('if.spanning-tree.guard', 'spanning-tree guard {root|loop|none}:which',
      { guard: 'Change an interface\'s spanning tree guard mode', root: 'Set guard mode to root guard', loop: 'Set guard mode to loop guard', none: 'Set guard mode to none' },
      'spanning-tree guard', 29,
      function (s) { return s.guard === null || s.guard === undefined ? [] : [' spanning-tree guard ' + s.guard]; },
      'interface GigabitEthernet0/1\n spanning-tree guard root',
      function (ctx) { each(ctx, function (s) { s.guard = ctx.negated ? null : ctx.args.which; }); }),

    spec('if.spanning-tree.bpdufilter', 'spanning-tree bpdufilter {enable|disable}:how',
      { bpdufilter: 'Don\'t send or receive BPDUs on this interface', enable: 'Enable BPDU filtering for this interface', disable: 'Disable BPDU filtering for this interface' },
      'spanning-tree bpdufilter', 31,
      function (s) { return s.bpdufilter === null || s.bpdufilter === undefined ? [] : [' spanning-tree bpdufilter ' + (s.bpdufilter ? 'enable' : 'disable')]; },
      'interface FastEthernet0/2\n spanning-tree bpdufilter enable',
      function (ctx) { each(ctx, function (s) { s.bpdufilter = ctx.negated ? null : ctx.args.how === 'enable'; }); })
  ];
});
