// src/commands/global/ipv6.js — "ipv6 unicast-routing", "ipv6 cef" and "ipv6 route": IPv6 forwarding and static routes. [P4-15]
CT.define('commands/global/ipv6', ['util/ipv6'], function (v6) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var HELP = {
    ipv6: 'Global IPv6 configuration commands', 'unicast-routing': 'Enable unicast routing', cef: 'Cisco Express Forwarding for IPv6', route: 'Configure static routes',
    '<ipv6prefix:prefix>': 'IPv6 prefix', '<interface:if>': 'Interface name', '<ipv6:next>': 'IPv6 address of next-hop', '<number(1-254):ad>': 'Distance metric for this route'
  };
  var PFX = 'ipv6 route <ipv6prefix:prefix> ';

  function routeLines(tree) {
    return (tree.ipv6 ? tree.ipv6.routes : []).map(function (r) {
      return 'ipv6 route ' + r.prefix + '/' + r.len + (r.iface ? ' ' + r.iface : '') + (r.next ? ' ' + r.next : '') + (r.ad && r.ad !== 1 ? ' ' + r.ad : '');
    });
  }

  function same(a, b) { return a.prefix === b.prefix && a.len === b.len && (a.next || null) === (b.next || null) && (a.iface || null) === (b.iface || null); }

  function runRoute(ctx) {
    var p = v6.parsePrefix(ctx.args.prefix);
    var net = v6.format(v6.network(p.addr, p.len));
    if (net !== v6.format(p.addr)) { ctx.out.print('% Inconsistent address and mask'); return; }
    var wanted = { prefix: net, len: p.len, next: ctx.args.next || null, iface: ctx.args.if || null, ad: ctx.args.ad || 1 };
    if (wanted.next && v6.isLinkLocal(v6.parse(wanted.next)) && !wanted.iface) { ctx.out.print('% Interface has to be specified for a link-local nexthop'); return; }
    var routes = ctx.config.ipv6.routes;
    if (ctx.negated) {
      var kept = routes.filter(function (r) { return !same(r, wanted); });
      if (kept.length === routes.length) { ctx.out.print('%No matching route to delete'); return; }
      ctx.config.ipv6.routes = kept;
    } else if (!routes.some(function (r) { return same(r, wanted); })) {
      routes.push(wanted);
    }
    ctx.configChanged('config');
  }

  function route(id, syntax) {
    return { id: id, modes: ['global-config'], scope: ROUTER, syntax: syntax, help: HELP, no: { syntax: syntax }, run: runRoute };
  }

  return [
    {
      id: 'global.ipv6.unicast-routing', modes: ['global-config'], scope: ROUTER, syntax: 'ipv6 unicast-routing', help: HELP, no: { syntax: 'ipv6 unicast-routing' },
      render: { section: 'ipv6-cef', order: 10, lines: function (tree) { 
        var on = tree.ipv6 && tree.ipv6.unicastRouting;
        if (typeof tree.ipRouting === 'boolean') return on ? ['ipv6 unicast-routing'] : []; // a multilayer switch prints neither ipv6 cef line
        return on ? ['ipv6 unicast-routing', 'ipv6 cef'] : ['no ipv6 cef'];
      } },
      examples: ['ipv6 unicast-routing'],
      run: function (ctx) { ctx.config.ipv6.unicastRouting = !ctx.negated; ctx.configChanged('config'); }
    },
    {
      id: 'global.ipv6.cef', modes: ['global-config'], scope: ROUTER, syntax: 'ipv6 cef', help: HELP, hidden: true, // "no ipv6 cef" is the template's own hidden command
      run: function () {}
    },
    route('global.ipv6.route.next', PFX + '<ipv6:next> [<number(1-254):ad>]'),
    route('global.ipv6.route.if-next', PFX + '<interface:if> <ipv6:next> [<number(1-254):ad>]'),
    Object.assign(route('global.ipv6.route.if', PFX + '<interface:if> [<number(1-254):ad>]'), {
      render: { section: 'ipv6-routes', order: 10, lines: routeLines },
      examples: ['ipv6 route 2001:DB8:2::/64 2001:DB8:12::2', 'ipv6 route ::/0 GigabitEthernet0/0 FE80::2', 'ipv6 route 2001:DB8:3::/64 GigabitEthernet0/1', 'ipv6 route 2001:DB8:4::/64 2001:DB8:12::2 5']
    })
  ];
});