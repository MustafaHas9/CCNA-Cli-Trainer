// src/commands/show/ipv6.js — show ipv6 interface [brief|IF], show ipv6 route, show ipv6 neighbors. [P4-15]
CT.define('commands/show/ipv6', ['util/text', 'util/ipv6', 'model/config', 'model/ifname'], function (text, v6, modelConfig, ifname) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'], routerOnly: true };
  var MODES = ['user-exec', 'priv-exec'];
  var HELP = {
    show: 'Show running system information', ipv6: 'IPv6 information', interface: 'IPv6 interface status and configuration', brief: 'Brief summary of IPv6 status and configuration',
    '<interface:if>': 'Interface name', route: 'IPv6 routing table', neighbors: 'IPv6 neighbor cache entries'
  };
  var CODES = ['IPv6 Routing Table - default - {N} entries', 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route',
    '       B - BGP, HA - Home Agent, MR - Mobile Router, R - RIP', '       H - NHRP, I1 - ISIS L1, I2 - ISIS L2, IA - ISIS interarea',
    '       IS - ISIS summary, D - EIGRP, EX - EIGRP external, NM - NEMO', '       ND - ND Default, NDp - ND Prefix, DCE - Destination, NDr - Redirect',
    '       O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1, OE2 - OSPF ext 2', '       ON1 - OSPF NSSA ext 1, ON2 - OSPF NSSA ext 2'];

  function f(a) { return v6.format(a); }

  function brief(ctx) {
    var out = [];
    modelConfig.interfaceNames(ctx.profile, ctx.config).forEach(function (name) {
      var d = ctx.lab.iface(name);
      out.push(text.padRight(name, 23) + '[' + d.status + '/' + d.protocol + ']');
      var addrs = ctx.lab.ipv6Addresses(name);
      if (!addrs.length) out.push('    unassigned');
      addrs.forEach(function (a) { out.push('    ' + f(a.addr)); });
    });
    ctx.out.lines(out);
  }

  function detail(ctx) {
    var name = ctx.args.if;
    var cfg = ctx.config.interfaces[name];
    var d = ctx.lab.iface(name);
    var addrs = ctx.lab.ipv6Addresses(name);
    if (!cfg || !cfg.ipv6 || !addrs.length) { ctx.out.print('%IPv6 not enabled on interface'); return; }
    var routing = ctx.config.ipv6.unicastRouting;
    var ll = addrs.filter(function (a) { return a.kind === 'link-local'; })[0];
    var globals = addrs.filter(function (a) { return a.kind === 'global'; });
    var out = [name + ' is ' + d.status + ', line protocol is ' + d.protocol, '  IPv6 is enabled, link-local address is ' + f(ll.addr) + ' ', '  No Virtual link-local address(es):'];
    if (globals.length) {
      out.push('  Global unicast address(es):');
      globals.forEach(function (a) {
        out.push('    ' + f(a.addr) + ', subnet is ' + f(v6.network(a.addr, a.len)) + '/' + a.len + ' ' + (a.auto ? '[EUI/CAL/PRE]' : (a.eui ? '[EUI]' : '')));
        if (a.auto) out.push('      valid lifetime 2591998, preferred lifetime 604798');
      });
    } else out.push('  No global unicast address is configured');
    out.push('  Joined group address(es):', '    FF02::1');
    if (routing) out.push('    FF02::2');
    var seen = {};
    globals.concat([ll]).forEach(function (a) { var s = f(v6.solicitedNode(a.addr)); if (!seen[s]) { seen[s] = true; out.push('    ' + s); } });
    out.push('  MTU is 1500 bytes', '  ICMP error messages limited to one every 100 milliseconds', '  ICMP redirects are enabled', '  ICMP unreachables are enabled',
      '  ND DAD is enabled, number of DAD attempts: 1', '  ND reachable time is 30000 milliseconds (using 30000)');
    if (routing) {
      out.push('  ND advertised reachable time is 0 (unspecified)', '  ND advertised retransmit interval is 0 (unspecified)', '  ND router advertisements are sent every 200 seconds',
        '  ND router advertisements live for 1800 seconds', '  ND advertised default router preference is Medium');
    } else out.push('  ND NS retransmit interval is 1000 milliseconds');
    out.push('  Hosts use stateless autoconfig for addresses.');
    ctx.out.lines(out);
  }

  function route(ctx) {
    if (!ctx.config.ipv6.unicastRouting) { ctx.out.print('% IPv6 routing not enabled'); return; }
    var rows = ctx.lab.ipv6Table();
    var out = [];
    rows.forEach(function (r) {
      var via;
      if (r.code === 'C') via = 'via ' + r.iface + ', directly connected';
      else if (r.code === 'L') via = 'via ' + r.iface + ', receive';
      else if (r.via) via = 'via ' + f(r.via) + (r.explicitIface || r.code === 'ND' || r.code === 'O' ? ', ' + r.iface : '');
      else via = 'via ' + r.iface + ', directly connected';
      out.push(text.padRight(r.ext ? 'OE2' : r.code, 4) + f(r.prefix) + '/' + r.len + ' [' + r.ad + '/' + r.metric + ']', '     ' + via);
    });
    out.push('L   FF00::/8 [0/0]', '     via Null0, receive');
    ctx.out.lines(CODES.map(function (l) { return l.replace('{N}', rows.length + 1); }).concat(out));
  }

  function neighbors(ctx) {
    var out = ['IPv6 Address                              Age Link-layer Addr State Interface'];
    ctx.lab.ipv6Neighbors().forEach(function (e) {
      out.push(text.padRight(e.addr, 41) + text.padLeft(e.age, 4) + ' ' + e.mac + '  ' + text.padRight(e.state, 5) + ' ' + ifname.short(e.iface, ctx.profile));
    });
    ctx.out.lines(out);
  }

  function spec(id, syntax, run) { return { id: id, modes: MODES, altScope: { ipv6: ROUTER }, syntax: syntax, pipe: true, help: HELP, run: run }; }

  return [
    spec('show.ipv6.interface.brief', 'show ipv6 interface brief', brief),
    spec('show.ipv6.interface', 'show ipv6 interface <interface:if>', detail),
    spec('show.ipv6.route', 'show ipv6 route', route),
    spec('show.ipv6.neighbors', 'show ipv6 neighbors', neighbors)
  ];
});