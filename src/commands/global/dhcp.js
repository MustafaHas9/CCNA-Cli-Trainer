// src/commands/global/dhcp.js — "ip dhcp excluded-address", "ip dhcp pool" and the commands of the pool mode. [P4-11]
CT.define('commands/global/dhcp', ['util/ip'], function (ip) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var BOTH = { deviceKinds: ['router', 'switch'] }; // ip dhcp also leads to DHCP snooping on a switch
  var MODES = ['config-dhcp'];

  function changed(ctx) { ctx.configChanged('config'); }
  function pool(ctx) { return ctx.config.dhcp.pools.filter(function (p) { return p.name === ctx.modeContext.pool; })[0]; }

  function leaseText(l) { return l === 'infinite' ? 'lease infinite' : 'lease ' + l.days + (l.hours || l.minutes ? ' ' + l.hours : '') + (l.minutes ? ' ' + l.minutes : ''); }

  function lines(tree) {
    var out = [];
    tree.dhcp.excluded.forEach(function (x) { out.push('ip dhcp excluded-address ' + x.low + (x.high && x.high !== x.low ? ' ' + x.high : '')); });
    if (tree.dhcp.excluded.length) out.push('!');
    tree.dhcp.pools.forEach(function (p) {
      out.push('ip dhcp pool ' + p.name);
      if (p.network) out.push(' network ' + p.network + ' ' + p.mask);
      if (p.domain) out.push(' domain-name ' + p.domain);
      if (p.dns.length) out.push(' dns-server ' + p.dns.join(' '));
      if (p.routers.length) out.push(' default-router ' + p.routers.join(' '));
      if (p.lease) out.push(' ' + leaseText(p.lease));
      out.push('!');
    });
    return out;
  }

  var IP = { ip: 'Global IP configuration subcommands', dhcp: 'Configure DHCP server and relay parameters' };

  return [
    {
      id: 'global.ip.dhcp.excluded', modes: ['global-config'], altScope: { dhcp: BOTH, 'excluded-address': ROUTER },
      syntax: 'ip dhcp excluded-address <ipv4:low> [<ipv4:high>]',
      help: Object.assign({ 'excluded-address': 'Prevent DHCP from assigning certain addresses', '<ipv4:low>': 'Low IP address', '<ipv4:high>': 'High IP address' }, IP),
      no: { syntax: 'ip dhcp excluded-address <ipv4:low> [<ipv4:high>]' },
      render: { section: 'dhcp', order: 10, lines: lines },
      examples: ['ip dhcp excluded-address 10.1.1.1 10.1.1.10\nip dhcp pool LAN\n network 10.1.1.0 255.255.255.0\n default-router 10.1.1.1\n dns-server 8.8.8.8 8.8.4.4\n domain-name lab.local\n lease 2 12 30'],
      run: function (ctx) {
        var a = ctx.args;
        var same = function (x) { return x.low === a.low && x.high === (a.high || a.low); };
        ctx.config.dhcp.excluded = ctx.config.dhcp.excluded.filter(function (x) { return !same(x); });
        if (!ctx.negated) {
          if (a.high && ip.parse(a.high) < ip.parse(a.low)) { ctx.out.print('%Start address must be less than end address'); return; }
          ctx.config.dhcp.excluded.push({ low: a.low, high: a.high || a.low });
        }
        changed(ctx);
      }
    },
    {
      id: 'global.ip.dhcp.pool', modes: ['global-config'], altScope: { dhcp: BOTH, pool: ROUTER },
      syntax: 'ip dhcp pool <word:name>',
      help: Object.assign({ pool: 'Configure DHCP address pools', '<word:name>': 'Pool name' }, IP),
      no: { syntax: 'ip dhcp pool <word:name>' },
      run: function (ctx) {
        var name = ctx.args.name;
        if (ctx.negated) { ctx.config.dhcp.pools = ctx.config.dhcp.pools.filter(function (p) { return p.name !== name; }); changed(ctx); return; }
        if (!ctx.config.dhcp.pools.some(function (p) { return p.name === name; })) {
          ctx.config.dhcp.pools.push({ name: name, network: null, mask: null, routers: [], dns: [], domain: null, lease: null });
          changed(ctx);
        }
        ctx.enterMode('config-dhcp', { pool: name });
      }
    },
    {
      id: 'dhcp.network', modes: MODES,
      syntax: 'network <ipv4:net> <ipv4:mask>',
      help: { network: 'Network number and mask', '<ipv4:net>': 'Network number in dotted-decimal format', '<ipv4:mask>': 'Network mask or prefix length (/nn)' },
      no: { syntax: 'network [<ipv4:net> <ipv4:mask>]' },
      run: function (ctx) {
        var p = pool(ctx);
        if (ctx.negated) { p.network = null; p.mask = null; changed(ctx); return; }
        if (!ip.isValidMask(ctx.args.mask)) { ctx.out.print('Bad mask ' + ip.maskHex(ctx.args.mask) + ' for address ' + ctx.args.net); return; }
        p.network = ip.network(ctx.args.net, ctx.args.mask);
        p.mask = ctx.args.mask;
        changed(ctx);
      }
    },
    {
      id: 'dhcp.network.prefix', modes: MODES,
      syntax: 'network <ipv4:net> <word:prefix>',
      help: { network: 'Network number and mask', '<ipv4:net>': 'Network number in dotted-decimal format', '<word:prefix>': 'Network mask or prefix length (/nn)' },
      run: function (ctx) {
        var m = /^\/(\d{1,2})$/.exec(ctx.args.prefix);
        if (!m || parseInt(m[1], 10) > 32) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
        var p = pool(ctx);
        p.mask = ip.prefixToMask(parseInt(m[1], 10));
        p.network = ip.network(ctx.args.net, p.mask);
        changed(ctx);
      }
    },
    {
      id: 'dhcp.default-router', modes: MODES, syntax: 'default-router <ipv4:a> [<ipv4:b>] [<ipv4:c>]',
      help: { 'default-router': "Default routers", '<ipv4:a>': 'Router\'s IP address', '<ipv4:b>': 'Router\'s IP address', '<ipv4:c>': 'Router\'s IP address' },
      no: { syntax: 'default-router [<ipv4:a>]' },
      run: function (ctx) { var a = ctx.args; pool(ctx).routers = ctx.negated ? [] : [a.a, a.b, a.c].filter(Boolean); changed(ctx); }
    },
    {
      id: 'dhcp.dns-server', modes: MODES, syntax: 'dns-server <ipv4:a> [<ipv4:b>] [<ipv4:c>]',
      help: { 'dns-server': 'Set name server', '<ipv4:a>': 'Server\'s IP address', '<ipv4:b>': 'Server\'s IP address', '<ipv4:c>': 'Server\'s IP address' },
      no: { syntax: 'dns-server [<ipv4:a>]' },
      run: function (ctx) { var a = ctx.args; pool(ctx).dns = ctx.negated ? [] : [a.a, a.b, a.c].filter(Boolean); changed(ctx); }
    },
    {
      id: 'dhcp.domain-name', modes: MODES, syntax: 'domain-name <word:domain>',
      help: { 'domain-name': 'Domain name', '<word:domain>': 'Domain name' },
      no: { syntax: 'domain-name [<word:domain>]' },
      run: function (ctx) { pool(ctx).domain = ctx.negated ? null : ctx.args.domain; changed(ctx); }
    },
    {
      id: 'dhcp.lease', modes: MODES, syntax: 'lease <number(0-365):days> [<number(0-23):hours> [<number(0-59):minutes>]]',
      help: { lease: 'Address lease time', '<number(0-365):days>': 'Days', '<number(0-23):hours>': 'Hours', '<number(0-59):minutes>': 'Minutes' },
      no: { syntax: 'lease [<number(0-365):days>]' },
      run: function (ctx) {
        pool(ctx).lease = ctx.negated ? null : { days: ctx.args.days, hours: ctx.args.hours || 0, minutes: ctx.args.minutes || 0 };
        changed(ctx);
      }
    },
    {
      id: 'dhcp.lease.infinite', modes: MODES, syntax: 'lease infinite',
      help: { lease: 'Address lease time', infinite: 'Infinite lease' },
      run: function (ctx) { pool(ctx).lease = 'infinite'; changed(ctx); }
    }
  ];
});
