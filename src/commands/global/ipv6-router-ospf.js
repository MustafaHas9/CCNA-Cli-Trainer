// src/commands/global/ipv6-router-ospf.js — "ipv6 router ospf <pid>" and the commands of its configuration mode (OSPFv3). [P4-16]
CT.define('commands/global/ipv6-router-ospf', [], function () {
  'use strict';

  var MODES = ['config-rtr'];
  var ROUTER = { deviceKinds: ['router'], routerOnly: true };

  function lines(tree) {
    var p = tree.ospfv3;
    if (!p) return [];
    var out = ['ipv6 router ospf ' + p.pid];
    if (p.routerId) out.push(' router-id ' + p.routerId);
    if (p.refBw !== 100) out.push(' auto-cost reference-bandwidth ' + p.refBw);
    if (p.passiveDefault) out.push(' passive-interface default');
    p.passive.forEach(function (n) { if (!p.passiveDefault) out.push(' passive-interface ' + n); });
    p.nonPassive.forEach(function (n) { if (p.passiveDefault) out.push(' no passive-interface ' + n); });
    if (p.defaultOriginate) out.push(' default-information originate' + (p.defaultOriginate.always ? ' always' : ''));
    return out.concat(['!']);
  }

  function process(ctx) { return ctx.config.ospfv3; }
  function changed(ctx) { ctx.configChanged('config'); }
  function remove(list, name) { var i = list.indexOf(name); if (i !== -1) list.splice(i, 1); }
  function add(list, name) { if (list.indexOf(name) === -1) list.push(name); }

  return [
    {
      id: 'global.ipv6.router.ospf', modes: ['global-config'], scope: ROUTER,
      syntax: 'ipv6 router ospf <number(1-65535):pid>',
      help: { ipv6: 'Global IPv6 configuration commands', router: 'Enable an IPV6 routing process', ospf: 'Open Shortest Path First (OSPF)', '<number(1-65535):pid>': 'Process ID' },
      no: { syntax: 'ipv6 router ospf <number(1-65535):pid>' },
      render: { section: 'ospfv3', order: 10, lines: lines },
      examples: ['ipv6 router ospf 1\n router-id 1.1.1.1\n passive-interface default\n no passive-interface GigabitEthernet0/0\n default-information originate always\n auto-cost reference-bandwidth 1000\n!'],
      run: function (ctx) {
        var p = ctx.config.ospfv3;
        if (ctx.negated) {
          if (p && p.pid === ctx.args.pid) { ctx.config.ospfv3 = null; changed(ctx); }
          return;
        }
        if (p && p.pid !== ctx.args.pid) { ctx.out.print('% Only one OSPFv3 process (' + p.pid + ') is supported by this trainer'); return; }
        if (!p) {
          ctx.config.ospfv3 = { pid: ctx.args.pid, routerId: null, passive: [], passiveDefault: false, nonPassive: [], defaultOriginate: null, refBw: 100 };
          changed(ctx);
        }
        ctx.enterMode('config-rtr', { protocol: 'ospfv3' });
      }
    },
    {
      id: 'rtr.router-id', modes: MODES, syntax: 'router-id <ipv4:id>',
      help: { 'router-id': 'router-id for this OSPF process', '<ipv4:id>': 'OSPF router-id in IP address format' },
      no: { syntax: 'router-id [<ipv4:id>]' },
      run: function (ctx) { process(ctx).routerId = ctx.negated ? null : ctx.args.id; changed(ctx); }
    },
    {
      id: 'rtr.passive-default', modes: MODES, syntax: 'passive-interface default',
      help: { 'passive-interface': 'Suppress routing updates on an interface', 'default': 'Suppress routing updates on all interfaces' },
      no: { syntax: 'passive-interface default' },
      run: function (ctx) { var p = process(ctx); p.passiveDefault = !ctx.negated; p.passive = []; p.nonPassive = []; changed(ctx); }
    },
    {
      id: 'rtr.passive-interface', modes: MODES, syntax: 'passive-interface <interface:if>',
      help: { 'passive-interface': 'Suppress routing updates on an interface', '<interface:if>': 'Interface name' },
      no: { syntax: 'passive-interface <interface:if>' },
      run: function (ctx) {
        var p = process(ctx);
        var name = ctx.args.if;
        if (p.passiveDefault) (ctx.negated ? add : remove)(p.nonPassive, name);
        else (ctx.negated ? remove : add)(p.passive, name);
        changed(ctx);
      }
    },
    {
      id: 'rtr.default-information', modes: MODES, syntax: 'default-information originate [{always}:always]',
      help: { 'default-information': 'Control distribution of default information', originate: 'Distribute a default route', always: 'Always advertise default route' },
      no: { syntax: 'default-information originate [{always}:always]' },
      run: function (ctx) { process(ctx).defaultOriginate = ctx.negated ? null : { always: !!ctx.args.always }; changed(ctx); }
    },
    {
      id: 'rtr.auto-cost', modes: MODES, syntax: 'auto-cost reference-bandwidth <number(1-4294967):mbps>',
      help: { 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', 'reference-bandwidth': 'Use reference bandwidth method to assign OSPF cost', '<number(1-4294967):mbps>': 'The reference bandwidth in terms of Mbits per second' },
      no: { syntax: 'auto-cost reference-bandwidth' },
      run: function (ctx) {
        process(ctx).refBw = ctx.negated ? 100 : ctx.args.mbps;
        if (!ctx.negated) {
          ctx.out.print('% OSPFv3: Reference bandwidth is changed.');
          ctx.out.print('        Please ensure reference bandwidth is consistent across all routers.');
        }
        changed(ctx);
      }
    },
    {
      id: 'rtr.log-adjacency-changes', modes: MODES, hidden: true, syntax: 'log-adjacency-changes',
      help: { 'log-adjacency-changes': 'Log changes in adjacency state' },
      run: function () {}
    }
  ];
});