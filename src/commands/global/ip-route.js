// src/commands/global/ip-route.js — "[no] ip route <network> <mask> {next-hop | interface} [distance]". [P4-01]
CT.define('commands/global/ip-route', ['util/ip'], function (ip) {
  'use strict';

  var HELP = {
    ip: 'Global IP configuration subcommands',
    route: 'Establish static routes',
    '<ipv4:network>': 'Destination prefix',
    '<ipv4:mask>': 'Destination prefix mask',
    '<ipv4:nexthop>': "Forwarding router's address",
    '<interface:if>': 'Outgoing interface',
    '<number(1-255):ad>': 'Distance metric for this route'
  };

  function sameRoute(a, b) {
    return a.network === b.network && a.mask === b.mask && a.nextHop === b.nextHop && a.iface === b.iface;
  }

  function run(ctx) {
    var a = ctx.args;
    var routes = ctx.config.ip.routes;

    if (!ip.isValidMask(a.mask) || ip.network(a.network, a.mask) !== a.network) {
      ctx.out.print('%Inconsistent address and mask');
      return;
    }
    var wanted = { network: a.network, mask: a.mask, nextHop: a.nexthop || null, iface: a.if || null, ad: a.ad || 1 };

    if (ctx.negated) {
      // "no ip route <network> <mask>" removes every route to that prefix; naming a next hop or interface narrows it.
      var kept = routes.filter(function (r) {
        if (r.network !== wanted.network || r.mask !== wanted.mask) return true;
        if (wanted.nextHop && r.nextHop !== wanted.nextHop) return true;
        if (wanted.iface && r.iface !== wanted.iface) return true;
        return false;
      });
      if (kept.length === routes.length) { ctx.out.print('%No matching route to delete'); return; }
      ctx.config.ip.routes = kept;
      ctx.configChanged('config');
      return;
    }

    if (wanted.iface && !ctx.config.interfaces[wanted.iface]) { ctx.out.print("% Invalid input detected at '^' marker."); return; }

    var mine = Object.keys(ctx.config.interfaces).some(function (name) {
      var cfg = ctx.config.interfaces[name];
      return cfg.ip && cfg.ip.address === wanted.nextHop;
    });
    if (mine) { ctx.out.print("%Invalid next hop address (it's this router)"); return; }

    for (var i = 0; i < routes.length; i++) {
      if (sameRoute(routes[i], wanted)) { routes[i] = wanted; ctx.configChanged('config'); return; }
    }
    routes.push(wanted);
    ctx.configChanged('config');
  }

  function line(r) {
    var parts = ['ip route', r.network, r.mask];
    if (r.iface) parts.push(r.iface);
    if (r.nextHop) parts.push(r.nextHop);
    if (r.ad !== 1) parts.push(r.ad);
    return parts.join(' ');
  }

  var TARGET = '{<ipv4:nexthop>|<interface:if> [<ipv4:nexthop>]}:via';

  return {
    id: 'global.ip.route',
    modes: ['global-config'],
    altScope: { route: { deviceKinds: ['router'] } },
    syntax: 'ip route <ipv4:network> <ipv4:mask> ' + TARGET + ' [<number(1-255):ad>]',
    help: HELP,
    no: { syntax: 'ip route <ipv4:network> <ipv4:mask> [' + TARGET + '] [<number(1-255):ad>]' },
    render: { section: 'ip-routes', order: 10, lines: function (tree) { return (tree.ip.routes || []).map(line); } },
    examples: ['ip route 192.168.3.0 255.255.255.0 192.168.2.2', 'ip route 0.0.0.0 0.0.0.0 GigabitEthernet0/0 10.0.0.1 5'],
    run: run
  };
});
