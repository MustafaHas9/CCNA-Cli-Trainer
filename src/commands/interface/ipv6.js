// src/commands/interface/ipv6.js — "ipv6 address" (static, EUI-64, link-local, autoconfig) and "ipv6 enable". [P4-15]
CT.define('commands/interface/ipv6', ['util/ipv6'], function (v6) {
  'use strict';

  var MODES = ['config-if'];
  var SCOPE = { ifKinds: ['routed', 'svi', 'subif', 'loopback'], needL3For: ['svi'] };
  var HELP = {
    ipv6: 'IPv6 interface subcommands', address: 'Configure IPv6 address on interface', enable: 'Enable IPv6 on interface', '<ipv6prefix:prefix>': 'IPv6 prefix',
    'eui-64': 'Use eui-64 interface identifier', '<ipv6:ll>': 'IPv6 link-local address', 'link-local': 'Use link-local address', autoconfig: 'Obtain address using autoconfiguration',
    default: 'Insert default route'
  };

  function lines(ifc) {
    var v = ifc.ipv6;
    if (!v) return [];
    var out = [];
    v.addresses.forEach(function (a) {
      if (a.linkLocal) out.push(' ipv6 address ' + a.addr + ' link-local');
      else out.push(' ipv6 address ' + a.addr + '/' + a.len + (a.eui64 ? ' eui-64' : ''));
    });
    if (v.autoconfig) out.push(' ipv6 address autoconfig' + (v.autoconfig.defaultRoute ? ' default' : ''));
    if (v.enabled) out.push(' ipv6 enable');
    return out;
  }

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { var v = ctx.config.interfaces[name].ipv6; if (v) fn(v, name); });
    ctx.configChanged('config');
  }

  function overlapping(ctx, name, addr, len) {
    var net = v6.network(v6.parse(addr), len);
    var hit = null;
    Object.keys(ctx.config.interfaces).forEach(function (other) {
      var v = ctx.config.interfaces[other].ipv6;
      if (!v || other === name || hit) return;
      v.addresses.forEach(function (a) { if (!a.linkLocal && a.len === len && v6.equal(v6.network(v6.parse(a.addr), a.len), net) && !a.eui64) hit = other; });
    });
    return hit;
  }

  function spec(id, syntax, noSyntax, extra) { return Object.assign({ id: id, modes: MODES, scope: SCOPE, syntax: syntax, help: HELP, no: { syntax: noSyntax } }, extra); }

  return [
    spec('if.ipv6.address', 'ipv6 address <ipv6prefix:prefix> [{eui-64}:eui]', 'ipv6 address [<ipv6prefix:prefix>]', {
      render: { section: 'interface', order: 45, lines: lines },
      examples: ['interface GigabitEthernet0/0\n ipv6 address 2001:DB8:1::1/64\n ipv6 address 2001:DB8:2::/64 eui-64\n ipv6 address FE80::1 link-local\n ipv6 enable', 'interface GigabitEthernet0/1\n ipv6 address autoconfig default'],
      run: function (ctx) {
        if (ctx.negated && ctx.args.prefix === undefined) {
          each(ctx, function (v) { v.addresses = []; v.autoconfig = false; });
          return;
        }
        var p = v6.parsePrefix(ctx.args.prefix);
        var text = v6.format(p.addr);
        var eui = ctx.args.eui !== undefined;
        if (!ctx.negated) {
          if (eui && p.len > 64) { ctx.out.print('% Prefix length is invalid for an EUI-64 address'); return; }
          if (v6.isMulticast(p.addr)) { ctx.out.print('% Invalid address: multicast'); return; }
          var clash = ctx.modeContext.interfaces.map(function (n) { return overlapping(ctx, n, text, p.len); }).filter(Boolean)[0];
          if (clash) { ctx.out.print('% ' + text + '/' + p.len + ' overlaps with ' + clash); return; }
        }
        each(ctx, function (v) {
          var at = v.addresses.findIndex(function (a) { return !a.linkLocal && a.addr === text && a.len === p.len; });
          if (ctx.negated) { if (at !== -1) v.addresses.splice(at, 1); return; }
          var entry = { addr: text, len: p.len, eui64: eui, linkLocal: false };
          if (at === -1) v.addresses.push(entry); else v.addresses[at] = entry;
        });
      }
    }),
    spec('if.ipv6.address.link-local', 'ipv6 address <ipv6:ll> link-local', 'ipv6 address <ipv6:ll> link-local', {
      run: function (ctx) {
        if (!v6.isLinkLocal(v6.parse(ctx.args.ll))) { ctx.out.print('% Invalid link-local address'); return; }
        each(ctx, function (v) {
          v.addresses = v.addresses.filter(function (a) { return !a.linkLocal; });
          if (!ctx.negated) v.addresses.push({ addr: ctx.args.ll, len: 10, eui64: false, linkLocal: true });
        });
      }
    }),
    spec('if.ipv6.address.autoconfig', 'ipv6 address autoconfig [{default}:def]', 'ipv6 address autoconfig', {
      run: function (ctx) { each(ctx, function (v) { v.autoconfig = ctx.negated ? false : { defaultRoute: ctx.args.def !== undefined }; }); }
    }),
    spec('if.ipv6.enable', 'ipv6 enable', 'ipv6 enable', {
      run: function (ctx) { each(ctx, function (v) { v.enabled = !ctx.negated; }); }
    })
  ];
});