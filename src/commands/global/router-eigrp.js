// src/commands/global/router-eigrp.js - "router eigrp <as>" and the commands of its configuration mode. [P4-33]
CT.define('commands/global/router-eigrp', [], function () {
  'use strict';

  var MODES = ['config-router-eigrp'];
  var ROUTER = { deviceKinds: ['router'] };

  function lines(tree) {
    var p = tree.eigrp;
    if (!p) return [];
    var out = ['router eigrp ' + p.as];
    if (p.routerId) out.push(' eigrp router-id ' + p.routerId);
    if (p.passiveDefault) out.push(' passive-interface default');
    p.passive.forEach(function (n) { if (!p.passiveDefault) out.push(' passive-interface ' + n); });
    p.nonPassive.forEach(function (n) { if (p.passiveDefault) out.push(' no passive-interface ' + n); });
    p.networks.forEach(function (n) { out.push(' network ' + n.network + (n.wildcard ? ' ' + n.wildcard : '')); });
    if (p.maxPaths !== 4) out.push(' maximum-paths ' + p.maxPaths);
    if (p.variance !== 1) out.push(' variance ' + p.variance);
    out.push(p.autoSummary ? ' auto-summary' : ' no auto-summary');
    return out.concat(['!']);
  }

  function changed(ctx) { ctx.configChanged('config'); }
  function remove(list, name) { var i = list.indexOf(name); if (i !== -1) list.splice(i, 1); }
  function add(list, name) { if (list.indexOf(name) === -1) list.push(name); }

  return [
    {
      id: 'global.router.eigrp', modes: ['global-config'], altScope: { router: ROUTER, eigrp: ROUTER },
      syntax: 'router eigrp <number(1-65535):as>',
      help: { router: 'Enable a routing process', eigrp: 'Enhanced Interior Gateway Routing Protocol (EIGRP)', '<number(1-65535):as>': 'Autonomous system number' },
      no: { syntax: 'router eigrp <number(1-65535):as>' },
      render: { section: 'ospf', order: 5, lines: lines },
      examples: ['router eigrp 100\n eigrp router-id 1.1.1.1\n passive-interface default\n no passive-interface GigabitEthernet0/0\n network 10.0.0.0 0.0.0.3\n network 192.168.1.0\n maximum-paths 2\n variance 2\n auto-summary'],
      run: function (ctx) {
        var p = ctx.config.eigrp;
        if (ctx.negated) {
          if (p && p.as === ctx.args.as) { ctx.config.eigrp = null; changed(ctx); }
          return;
        }
        if (p && p.as !== ctx.args.as) { ctx.out.print('% Only one EIGRP process (' + p.as + ') is supported by this trainer'); return; }
        if (!p) {
          ctx.config.eigrp = { as: ctx.args.as, routerId: null, networks: [], passive: [], passiveDefault: false, nonPassive: [], autoSummary: false, maxPaths: 4, variance: 1 };
          changed(ctx);
        }
        ctx.enterMode('config-router-eigrp', {});
      }
    },
    {
      id: 'eigrp.network', modes: MODES, syntax: 'network <ipv4:net> [<ipv4:wild>]',
      help: { network: 'Enable routing on an IP network', '<ipv4:net>': 'Network number', '<ipv4:wild>': 'EIGRP wild card bits' },
      no: { syntax: 'network <ipv4:net> [<ipv4:wild>]' },
      run: function (ctx) {
        var p = ctx.config.eigrp;
        var wild = ctx.args.wild || null;
        p.networks = p.networks.filter(function (n) { return !(n.network === ctx.args.net && n.wildcard === wild); });
        if (!ctx.negated) p.networks.push({ network: ctx.args.net, wildcard: wild });
        changed(ctx);
      }
    },
    {
      id: 'eigrp.router-id', modes: MODES, syntax: 'eigrp router-id <ipv4:id>',
      help: { eigrp: 'EIGRP specific commands', 'router-id': 'router ID for this EIGRP process', '<ipv4:id>': 'EIGRP router-id in IP address format' },
      no: { syntax: 'eigrp router-id [<ipv4:id>]' },
      run: function (ctx) { ctx.config.eigrp.routerId = ctx.negated ? null : ctx.args.id; changed(ctx); }
    },
    {
      id: 'eigrp.passive-default', modes: MODES, syntax: 'passive-interface default',
      help: { 'passive-interface': 'Suppress routing updates on an interface', default: 'Suppress routing updates on all interfaces' },
      no: { syntax: 'passive-interface default' },
      run: function (ctx) { var p = ctx.config.eigrp; p.passiveDefault = !ctx.negated; if (ctx.negated) { p.passive = []; p.nonPassive = []; } changed(ctx); }
    },
    {
      id: 'eigrp.passive-interface', modes: MODES, syntax: 'passive-interface <interface:if>',
      help: { 'passive-interface': 'Suppress routing updates on an interface', '<interface:if>': 'Interface name' },
      no: { syntax: 'passive-interface <interface:if>' },
      run: function (ctx) {
        var p = ctx.config.eigrp;
        var name = ctx.args.if;
        if (p.passiveDefault) { if (ctx.negated) add(p.nonPassive, name); else remove(p.nonPassive, name); }
        else if (ctx.negated) remove(p.passive, name); else add(p.passive, name);
        changed(ctx);
      }
    },
    {
      id: 'eigrp.auto-summary', modes: MODES, syntax: 'auto-summary',
      help: { 'auto-summary': 'Enable automatic network number summarization' },
      no: { syntax: 'auto-summary' },
      run: function (ctx) { ctx.config.eigrp.autoSummary = !ctx.negated; changed(ctx); }
    },
    {
      id: 'eigrp.maximum-paths', modes: MODES, syntax: 'maximum-paths <number(1-32):n>',
      help: { 'maximum-paths': 'Forward packets over multiple paths', '<number(1-32):n>': 'Number of paths' },
      no: { syntax: 'maximum-paths [<number(1-32):n>]' },
      run: function (ctx) { ctx.config.eigrp.maxPaths = ctx.negated ? 4 : ctx.args.n; changed(ctx); }
    },
    {
      id: 'eigrp.variance', modes: MODES, syntax: 'variance <number(1-128):n>',
      help: { variance: 'Control load balancing variance', '<number(1-128):n>': 'Metric variance multiplier' },
      no: { syntax: 'variance [<number(1-128):n>]' },
      run: function (ctx) { ctx.config.eigrp.variance = ctx.negated ? 1 : ctx.args.n; changed(ctx); }
    }
  ];
});