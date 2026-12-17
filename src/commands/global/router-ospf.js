// src/commands/global/router-ospf.js — "router ospf <pid>" and the commands of its configuration mode. [P4-08]
CT.define('commands/global/router-ospf', ['util/ip'], function (ip) {
  'use strict';

  var MODES = ['config-router'];
  var ROUTER = { deviceKinds: ['router'] };

  function lines(tree) {
    var p = tree.ospf;
    if (!p) return [];
    var out = ['router ospf ' + p.pid];
    if (p.routerId) out.push(' router-id ' + p.routerId);
    out.push(' log-adjacency-changes');
    Object.keys(p.areas || {}).sort(function (x, y) { return x - y; }).forEach(function (a) {
      var cfg = p.areas[a];
      if (cfg.stub) out.push(' area ' + a + ' stub' + (cfg.stub === 'no-summary' ? ' no-summary' : ''));
      if (cfg.nssa) out.push(' area ' + a + ' nssa' + (cfg.nssaDefault ? ' default-information-originate' : '') + (cfg.nssa === 'no-summary' ? ' no-summary' : ''));
      cfg.ranges.forEach(function (r) { out.push(' area ' + a + ' range ' + r.network + ' ' + r.mask + (r.notAdvertise ? ' not-advertise' : '')); });
    });
    if (p.refBw !== 100) out.push(' auto-cost reference-bandwidth ' + p.refBw);
    if (p.passiveDefault) out.push(' passive-interface default');
    p.passive.forEach(function (n) { if (!p.passiveDefault) out.push(' passive-interface ' + n); });
    p.nonPassive.forEach(function (n) { if (p.passiveDefault) out.push(' no passive-interface ' + n); });
    p.networks.forEach(function (n) { out.push(' network ' + n.network + ' ' + n.wildcard + ' area ' + n.area); });
    if (p.defaultOriginate) out.push(' default-information originate' + (p.defaultOriginate.always ? ' always' : ''));
    return out.concat(['!']);
  }

  function process(ctx) { return ctx.config.ospf; }
  function areaCfg(ctx, id) {
    var p = process(ctx);
    if (!p.areas) p.areas = {};
    return p.areas[id] || (p.areas[id] = { stub: false, nssa: false, nssaDefault: false, ranges: [] });
  }
  function prune(ctx, id) { var a = process(ctx).areas[id]; if (a && !a.stub && !a.nssa && !a.ranges.length) delete process(ctx).areas[id]; }
  function changed(ctx) { ctx.configChanged('config'); }
  function remove(list, name) { var i = list.indexOf(name); if (i !== -1) list.splice(i, 1); }
  function add(list, name) { if (list.indexOf(name) === -1) list.push(name); }

  var NSSA_HELP = { area: 'OSPF area parameters', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value', nssa: 'Specify a NSSA area', 'no-summary': 'Do not send summary LSA into NSSA', 'default-information-originate': 'Originate Type 7 default into NSSA area' };
  function nssaSpec(id, syntax, primary) {
    var spec = {
      id: id, modes: MODES, syntax: syntax, help: NSSA_HELP,
      run: function (ctx) {
        if (ctx.negated) {
          var gone = areaCfg(ctx, ctx.args.area);
          gone.nssa = false; gone.nssaDefault = false;
          prune(ctx, ctx.args.area);
          changed(ctx);
          return;
        }
        if (ctx.args.area === 0) { ctx.out.print('%OSPF: Backbone can not be configured as NSSA area'); return; }
        var cfg = areaCfg(ctx, ctx.args.area);
        cfg.nssa = ctx.args.nosum !== undefined ? 'no-summary' : 'nssa';
        cfg.nssaDefault = ctx.args.definfo !== undefined;
        cfg.stub = false;
        changed(ctx);
      }
    };
    if (primary) spec.no = { syntax: 'area <number(0-4294967295):area> nssa [{default-information-originate}:definfo] [{no-summary}:nosum]' };
    if (primary) spec.examples = ['router ospf 1\n log-adjacency-changes\n area 1 nssa default-information-originate no-summary\n area 2 nssa\n network 10.1.0.0 0.0.255.255 area 1'];
    return spec;
  }

  return [
    {
      id: 'global.router.ospf', modes: ['global-config'], scope: ROUTER,
      syntax: 'router ospf <number(1-65535):pid>',
      help: { router: 'Enable a routing process', ospf: 'Open Shortest Path First (OSPF)', '<number(1-65535):pid>': 'Process ID' },
      no: { syntax: 'router ospf <number(1-65535):pid>' },
      render: { section: 'ospf', order: 10, lines: lines },
      examples: ['router ospf 1\n router-id 1.1.1.1\n log-adjacency-changes\n network 10.0.0.0 0.0.0.3 area 0', 'router ospf 1\n log-adjacency-changes\n area 1 stub no-summary\n area 1 range 10.1.0.0 255.255.0.0\n area 2 range 10.2.0.0 255.255.0.0 not-advertise\n network 10.1.0.0 0.0.255.255 area 1'],
      run: function (ctx) {
        var p = ctx.config.ospf;
        if (ctx.negated) {
          if (p && p.pid === ctx.args.pid) { ctx.config.ospf = null; changed(ctx); }
          return;
        }
        if (p && p.pid !== ctx.args.pid) { ctx.out.print('% Only one OSPF process (' + p.pid + ') is supported by this trainer'); return; }
        if (!p) {
          ctx.config.ospf = { pid: ctx.args.pid, routerId: null, networks: [], passive: [], passiveDefault: false, nonPassive: [], defaultOriginate: null, refBw: 100, areas: {} };
          changed(ctx);
        }
        ctx.enterMode('config-router', { protocol: 'ospf' });
      }
    },
    {
      id: 'router.router-id', modes: MODES, syntax: 'router-id <ipv4:id>',
      help: { 'router-id': 'router-id for this OSPF process', '<ipv4:id>': 'OSPF router-id in IP address format' },
      no: { syntax: 'router-id [<ipv4:id>]' },
      run: function (ctx) { process(ctx).routerId = ctx.negated ? null : ctx.args.id; changed(ctx); }
    },
    {
      id: 'router.network', modes: MODES, syntax: 'network <ipv4:network> <ipv4:wildcard> area <number(0-4294967295):area>',
      help: { network: 'Enable routing on an IP network', '<ipv4:network>': 'Network number', '<ipv4:wildcard>': 'OSPF wild card bits', area: 'Set the OSPF area ID', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value' },
      no: { syntax: 'network <ipv4:network> <ipv4:wildcard> area <number(0-4294967295):area>' },
      run: function (ctx) {
        var a = ctx.args;
        var list = process(ctx).networks;
        var same = function (n) { return n.network === a.network && n.wildcard === a.wildcard && n.area === a.area; };
        if (ctx.negated) process(ctx).networks = list.filter(function (n) { return !same(n); });
        else if (!list.some(same)) list.push({ network: a.network, wildcard: a.wildcard, area: a.area });
        changed(ctx);
      }
    },
    {
      id: 'router.area.stub', modes: MODES, syntax: 'area <number(0-4294967295):area> stub [{no-summary}:nosum]',
      help: { area: 'OSPF area parameters', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value', stub: 'Settings for configuring the area as a stub', 'no-summary': 'Do not send summary LSA into stub area' },
      no: { syntax: 'area <number(0-4294967295):area> stub [{no-summary}:nosum]' },
      run: function (ctx) {
        var cfg = areaCfg(ctx, ctx.args.area);
        if (ctx.negated) cfg.stub = ctx.args.nosum !== undefined && cfg.stub ? 'stub' : false;
        else if (ctx.args.area === 0) { ctx.out.print('%OSPF: Backbone can not be configured as stub area'); return; }
        else { cfg.stub = ctx.args.nosum !== undefined ? 'no-summary' : 'stub'; cfg.nssa = false; cfg.nssaDefault = false; }
        prune(ctx, ctx.args.area);
        changed(ctx);
      }
    },
    nssaSpec('router.area.nssa', 'area <number(0-4294967295):area> nssa [{default-information-originate}:definfo] [{no-summary}:nosum]', true),
    nssaSpec('router.area.nssa.nosum-first', 'area <number(0-4294967295):area> nssa {no-summary}:nosum {default-information-originate}:definfo', false),
    {
      id: 'router.area.range', modes: MODES, syntax: 'area <number(0-4294967295):area> range <ipv4:network> <ipv4:mask> [{not-advertise}:nadv]',
      help: { area: 'OSPF area parameters', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value', range: 'Summarize routes matching address/mask (border routers only)', '<ipv4:network>': 'IP address to match', '<ipv4:mask>': 'IP mask for address', 'not-advertise': 'DoNotAdvertise this range' },
      no: { syntax: 'area <number(0-4294967295):area> range <ipv4:network> <ipv4:mask> [{not-advertise}:nadv]' },
      run: function (ctx) {
        var a = ctx.args;
        var cfg = areaCfg(ctx, a.area);
        cfg.ranges = cfg.ranges.filter(function (r) { return !(r.network === a.network && r.mask === a.mask); });
        if (!ctx.negated) cfg.ranges.push({ network: a.network, mask: a.mask, notAdvertise: a.nadv !== undefined, cost: null });
        prune(ctx, a.area);
        changed(ctx);
      }
    },
    {
      id: 'router.passive-default', modes: MODES, syntax: 'passive-interface default',
      help: { 'passive-interface': 'Suppress routing updates on an interface', 'default': 'Suppress routing updates on all interfaces' },
      no: { syntax: 'passive-interface default' },
      run: function (ctx) {
        var p = process(ctx);
        p.passiveDefault = !ctx.negated;
        p.passive = [];
        p.nonPassive = [];
        changed(ctx);
      }
    },
    {
      id: 'router.passive-interface', modes: MODES, syntax: 'passive-interface <interface:if>',
      help: { 'passive-interface': 'Suppress routing updates on an interface', '<interface:if>': 'Interface name' },
      no: { syntax: 'passive-interface <interface:if>' },
      run: function (ctx) {
        var p = process(ctx);
        var name = ctx.args.if;
        // Under "passive-interface default" the exceptions are listed instead.
        if (p.passiveDefault) { (ctx.negated ? add : remove)(p.nonPassive, name); }
        else (ctx.negated ? remove : add)(p.passive, name);
        changed(ctx);
      }
    },
    {
      id: 'router.default-information', modes: MODES, syntax: 'default-information originate [{always}:always]',
      help: { 'default-information': 'Control distribution of default information', originate: 'Distribute a default route', always: 'Always advertise default route' },
      no: { syntax: 'default-information originate [{always}:always]' },
      run: function (ctx) { process(ctx).defaultOriginate = ctx.negated ? null : { always: !!ctx.args.always }; changed(ctx); }
    },
    {
      id: 'router.auto-cost', modes: MODES, syntax: 'auto-cost reference-bandwidth <number(1-4294967):mbps>',
      help: { 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', 'reference-bandwidth': 'Use reference bandwidth method to assign OSPF cost', '<number(1-4294967):mbps>': 'The reference bandwidth in terms of Mbits per second' },
      no: { syntax: 'auto-cost reference-bandwidth' },
      run: function (ctx) {
        process(ctx).refBw = ctx.negated ? 100 : ctx.args.mbps;
        if (!ctx.negated) {
          ctx.out.print('% OSPF: Reference bandwidth is changed.');
          ctx.out.print('        Please ensure reference bandwidth is consistent across all routers.');
        }
        changed(ctx);
      }
    },
    {
      id: 'router.log-adjacency-changes', modes: MODES, hidden: true, syntax: 'log-adjacency-changes',
      help: { 'log-adjacency-changes': 'Log changes in adjacency state' },
      run: function () {}
    }
  ];
});
