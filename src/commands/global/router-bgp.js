// src/commands/global/router-bgp.js - "router bgp <as>" and the commands of its configuration mode. [P4-34]
CT.define('commands/global/router-bgp', ['util/ip'], function (ip) {
  'use strict';

  var MODES = ['config-router-bgp'];
  var ROUTER = { deviceKinds: ['router'] };

  function classfulMask(address) {
    var first = parseInt(address.split('.')[0], 10);
    return first < 128 ? '255.0.0.0' : first < 192 ? '255.255.0.0' : '255.255.255.0';
  }

  function lines(tree) {
    var p = tree.bgp;
    if (!p) return [];
    var out = ['router bgp ' + p.as];
    if (p.routerId) out.push(' bgp router-id ' + p.routerId);
    out.push(' bgp log-neighbor-changes');
    p.networks.forEach(function (n) { out.push(' network ' + n.network + (n.mask === classfulMask(n.network) ? '' : ' mask ' + n.mask)); });
    p.neighbors.forEach(function (n) {
      out.push(' neighbor ' + n.ip + ' remote-as ' + n.remoteAs);
      if (n.description) out.push(' neighbor ' + n.ip + ' description ' + n.description);
      if (n.shutdown) out.push(' neighbor ' + n.ip + ' shutdown');
      if (n.multihop) out.push(' neighbor ' + n.ip + ' ebgp-multihop ' + n.multihop);
      if (n.updateSource) out.push(' neighbor ' + n.ip + ' update-source ' + n.updateSource);
      if (n.nextHopSelf) out.push(' neighbor ' + n.ip + ' next-hop-self');
    });
    return out.concat(['!']);
  }

  function changed(ctx) { ctx.configChanged('config'); }
  function neighbor(ctx) { return ctx.config.bgp.neighbors.filter(function (n) { return n.ip === ctx.args.peer; })[0]; }
  var NB = { neighbor: 'Specify a neighbor router', '<ipv4:peer>': 'Neighbor address' };

  // "neighbor A.B.C.D <option>": the neighbour must have a remote-as first.
  function option(id, syntax, noSyntax, help, apply, example) {
    return {
      id: id, modes: MODES, syntax: syntax, help: Object.assign({}, NB, help), no: { syntax: noSyntax },
      examples: example ? [example] : undefined,
      run: function (ctx) {
        var n = neighbor(ctx);
        if (!n) { ctx.out.print('%BGP: Specify remote-as or peer-group commands first'); return; }
        apply(n, ctx);
        changed(ctx);
      }
    };
  }

  return [
    {
      id: 'global.router.bgp', modes: ['global-config'], altScope: { router: ROUTER, bgp: ROUTER },
      syntax: 'router bgp <number(1-65535):as>',
      help: { router: 'Enable a routing process', bgp: 'Border Gateway Protocol (BGP)', '<number(1-65535):as>': 'Autonomous system number' },
      no: { syntax: 'router bgp <number(1-65535):as>' },
      render: { section: 'ospf', order: 6, lines: lines },
      examples: ['router bgp 65001\n bgp router-id 1.1.1.1\n bgp log-neighbor-changes\n network 192.168.1.0\n network 172.16.0.0 mask 255.255.0.0\n neighbor 10.0.12.2 remote-as 65002\n neighbor 10.0.12.2 description to R2\n neighbor 3.3.3.3 remote-as 65001\n neighbor 3.3.3.3 ebgp-multihop 2\n neighbor 3.3.3.3 update-source Loopback0\n neighbor 3.3.3.3 next-hop-self\n neighbor 4.4.4.4 remote-as 65009\n neighbor 4.4.4.4 shutdown'],
      run: function (ctx) {
        var p = ctx.config.bgp;
        if (ctx.negated) {
          if (p && p.as === ctx.args.as) { ctx.config.bgp = null; changed(ctx); }
          return;
        }
        if (p && p.as !== ctx.args.as) { ctx.out.print('BGP is already running; AS is ' + p.as); return; }
        if (!p) { ctx.config.bgp = { as: ctx.args.as, routerId: null, neighbors: [], networks: [] }; changed(ctx); }
        ctx.enterMode('config-router-bgp', {});
      }
    },
    {
      id: 'bgp.router-id', modes: MODES, syntax: 'bgp router-id <ipv4:id>',
      help: { bgp: 'BGP specific commands', 'router-id': 'Override configured router identifier', '<ipv4:id>': 'Manually configured router identifier' },
      no: { syntax: 'bgp router-id [<ipv4:id>]' },
      run: function (ctx) { ctx.config.bgp.routerId = ctx.negated ? null : ctx.args.id; changed(ctx); }
    },
    {
      id: 'bgp.log-neighbor-changes', modes: MODES, hidden: true, syntax: 'bgp log-neighbor-changes',
      help: { bgp: 'BGP specific commands', 'log-neighbor-changes': 'Log neighbor up/down and reset reason' },
      no: { syntax: 'bgp log-neighbor-changes' },
      run: function () {}
    },
    {
      id: 'bgp.network', modes: MODES, syntax: 'network <ipv4:net> [mask <ipv4:mask>]',
      help: { network: 'Specify a network to announce via BGP', '<ipv4:net>': 'Network number', mask: 'Network mask', '<ipv4:mask>': 'Network mask' },
      no: { syntax: 'network <ipv4:net> [mask <ipv4:mask>]' },
      run: function (ctx) {
        var mask = ctx.args.mask || classfulMask(ctx.args.net);
        if (ip.network(ctx.args.net, mask) !== ctx.args.net) { ctx.out.print('%Bad mask ' + mask + ' for address ' + ctx.args.net); return; }
        var p = ctx.config.bgp;
        p.networks = p.networks.filter(function (n) { return !(n.network === ctx.args.net && n.mask === mask); });
        if (!ctx.negated) p.networks.push({ network: ctx.args.net, mask: mask });
        changed(ctx);
      }
    },
    {
      id: 'bgp.neighbor.remote-as', modes: MODES, syntax: 'neighbor <ipv4:peer> remote-as <number(1-65535):as>',
      help: Object.assign({}, NB, { 'remote-as': 'Specify a BGP neighbor', '<number(1-65535):as>': 'AS of remote neighbor' }),
      no: { syntax: 'neighbor <ipv4:peer> [remote-as <number(1-65535):as>]' },
      run: function (ctx) {
        var p = ctx.config.bgp;
        if (ctx.negated) { p.neighbors = p.neighbors.filter(function (n) { return n.ip !== ctx.args.peer; }); changed(ctx); return; }
        var n = neighbor(ctx);
        if (n) n.remoteAs = ctx.args.as;
        else p.neighbors.push({ ip: ctx.args.peer, remoteAs: ctx.args.as, updateSource: null, nextHopSelf: false, shutdown: false, description: null, multihop: 0 });
        changed(ctx);
      }
    },
    option('bgp.neighbor.description', 'neighbor <ipv4:peer> description <line:text>', 'neighbor <ipv4:peer> description [<line:text>]', { description: 'Neighbor specific description', '<line:text>': 'Up to 80 characters describing this neighbor' }, function (n, ctx) { n.description = ctx.negated ? null : ctx.args.text; }),
    option('bgp.neighbor.shutdown', 'neighbor <ipv4:peer> shutdown', 'neighbor <ipv4:peer> shutdown', { shutdown: 'Administratively shut down this neighbor' }, function (n, ctx) { n.shutdown = !ctx.negated; }),
    option('bgp.neighbor.next-hop-self', 'neighbor <ipv4:peer> next-hop-self', 'neighbor <ipv4:peer> next-hop-self', { 'next-hop-self': 'Disable the next hop calculation for this neighbor' }, function (n, ctx) { n.nextHopSelf = !ctx.negated; }),
    option('bgp.neighbor.update-source', 'neighbor <ipv4:peer> update-source <interface:if>', 'neighbor <ipv4:peer> update-source [<interface:if>]', { 'update-source': 'Source of routing updates', '<interface:if>': 'Interface name' }, function (n, ctx) { n.updateSource = ctx.negated ? null : ctx.args.if; }),
    option('bgp.neighbor.multihop', 'neighbor <ipv4:peer> ebgp-multihop [<number(1-255):ttl>]', 'neighbor <ipv4:peer> ebgp-multihop [<number(1-255):ttl>]', { 'ebgp-multihop': 'Allow EBGP neighbors not on directly connected networks', '<number(1-255):ttl>': 'maximum hop count' }, function (n, ctx) { n.multihop = ctx.negated ? 0 : (ctx.args.ttl || 255); })
  ];
});