// src/commands/global/nat.js — "ip nat pool" and "ip nat inside source {static | list}": what gets translated to what. [P4-10]
CT.define('commands/global/nat', ['util/ip'], function (ip) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'], routerOnly: true };
  var HELP = {
    ip: 'Global IP configuration subcommands', nat: 'NAT configuration commands', pool: 'Define pool of addresses', inside: 'Inside address translation',
    source: 'Source address translation', static: 'Specify static local->global mapping', list: 'Specify access list describing local addresses',
    interface: 'Specify interface for global address', overload: 'Overload an address translation',
    '<word:name>': 'Pool name', '<ipv4:start>': 'Start IP address', '<ipv4:end>': 'End IP address', netmask: 'Specify the network mask', '<ipv4:mask>': 'Network mask',
    'prefix-length': 'Specify the network mask length', '<number(1-32):len>': 'Network prefix length',
    '<ipv4:local>': 'Inside local IP address', '<ipv4:global>': 'Inside global IP address', '<word:acl>': 'Access list name or number',
    '<word:pool>': 'Name pool of global addresses', '<interface:if>': 'Interface name'
  };

  function changed(ctx) { ctx.configChanged('config'); }

  function runPool(ctx) {
    var nat = ctx.config.nat;
    var a = ctx.args;
    nat.pools = nat.pools.filter(function (p) { return p.name !== a.name; });
    if (ctx.negated) { nat.rules = nat.rules.filter(function (r) { return r.pool !== a.name; }); changed(ctx); return; }
    var mask = a.how === 'prefix-length' ? ip.prefixToMask(a.len) : a.mask;
    if (!ip.isValidMask(mask)) { ctx.out.print('%Invalid mask ' + mask); return; }
    if (ip.parse(a.start) > ip.parse(a.end)) { ctx.out.print('%End address less than start address'); return; }
    nat.pools.push({ name: a.name, start: a.start, end: a.end, mask: mask });
    changed(ctx);
  }

  function runStatic(ctx) {
    var nat = ctx.config.nat;
    var a = ctx.args;
    nat.static = nat.static.filter(function (s) { return !(s.local === a.local && (!ctx.negated || s.global === a.global)); });
    if (!ctx.negated) nat.static.push({ local: a.local, global: a.global });
    changed(ctx);
  }

  function runList(ctx) {
    var nat = ctx.config.nat;
    var a = ctx.args;
    nat.rules = nat.rules.filter(function (r) { return r.acl !== a.acl; });
    if (!ctx.negated) {
      var rule = { acl: a.acl, overload: !!a.overload };
      if (a.target === 'pool') rule.pool = a.pool; else rule.interface = a.if;
      nat.rules.push(rule);
    }
    changed(ctx);
  }

  function lines(tree) {
    var nat = tree.nat;
    if (!nat) return [];
    var out = nat.pools.map(function (p) { return 'ip nat pool ' + p.name + ' ' + p.start + ' ' + p.end + ' netmask ' + p.mask; });
    nat.rules.forEach(function (r) { out.push('ip nat inside source list ' + r.acl + ' ' + (r.pool ? 'pool ' + r.pool : 'interface ' + r.interface) + (r.overload ? ' overload' : '')); });
    nat.static.forEach(function (s) { out.push('ip nat inside source static ' + s.local + ' ' + s.global); });
    return out;
  }

  var POOL = 'ip nat pool <word:name> <ipv4:start> <ipv4:end> {netmask <ipv4:mask>|prefix-length <number(1-32):len>}:how';
  var LIST = 'ip nat inside source list <word:acl> {pool <word:pool>|interface <interface:if>}:target [{overload}:overload]';
  var STATIC = 'ip nat inside source static <ipv4:local> <ipv4:global>';

  return [
    {
      id: 'global.ip.nat.pool', modes: ['global-config'], altScope: { nat: ROUTER }, syntax: POOL, help: HELP, no: { syntax: POOL },
      render: { section: 'nat', order: 10, lines: lines },
      examples: ['ip nat pool PUBLIC 203.0.113.10 203.0.113.14 netmask 255.255.255.248\naccess-list 1 permit 10.1.1.0 0.0.0.255\nip nat inside source list 1 pool PUBLIC overload\nip nat inside source static 10.1.1.5 203.0.113.9'],
      run: runPool
    },
    { id: 'global.ip.nat.static', modes: ['global-config'], altScope: { nat: ROUTER }, syntax: STATIC, help: HELP, no: { syntax: STATIC }, run: runStatic },
    { id: 'global.ip.nat.list', modes: ['global-config'], altScope: { nat: ROUTER }, syntax: LIST, help: HELP, no: { syntax: LIST }, run: runList }
  ];
});
