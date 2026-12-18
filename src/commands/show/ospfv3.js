// src/commands/show/ospfv3.js — "show ipv6 ospf ..." and "show ipv6 protocols" (OSPFv3). [P4-16]
CT.define('commands/show/ospfv3', ['util/text', 'util/ipv6', 'model/ifname'], function (text, v6, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var ROUTER = { deviceKinds: ['router'] };
  var BASE = { show: 'Show running system information', ipv6: 'IPv6 information', ospf: 'OSPF information' };
  var STATE_BRIEF = { DR: 'DR', BDR: 'BDR', DROTHER: 'DROTH', P2P: 'P2P', LOOP: 'LOOP', DOWN: 'DOWN' };

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function seconds(n) { return '00:00:' + two(n); }
  function f(a) { return v6.format(a); }
  function spec(id, syntax, help, run) { return { id: id, modes: MODES, altScope: { ospf: ROUTER }, syntax: syntax, pipe: true, help: Object.assign({}, BASE, help), run: run }; }

  function neighbors(ctx) {
    var view = ctx.lab.ospfv3();
    if (!view.info || !view.info.neighbors.length) return;
    var lines = ['Neighbor ID     Pri   State           Dead Time   Interface ID    Interface'];
    view.info.neighbors.forEach(function (n) {
      var state = n.state + '/' + (n.role === '-' ? '  -' : n.role);
      var left = n.dead - (Math.floor(view.now / 1000) % n.hello);
      lines.push(text.padRight(n.rid, 16) + text.padLeft(String(n.priority), 3) + '   ' + text.padRight(state, 16) + text.padRight(seconds(left), 12) + text.padRight(String(n.ifIndex), 16) + n.iface);
    });
    ctx.out.lines(lines);
  }

  function brief(ctx) {
    var info = ctx.lab.ospfv3().info;
    if (!info) return;
    var lines = ['Interface    PID   Area            Intf ID    Cost  State Nbrs F/C'];
    info.ifaces.forEach(function (i) {
      var full = i.neighbors.filter(function (n) { return n.state === 'FULL'; }).length;
      lines.push(text.columns([ifname.short(i.name, ctx.profile), String(i.pid), String(i.area), String(i.ifIndex), String(i.cost), STATE_BRIEF[i.state]], [13, 6, 16, 11, 6, 6]) + full + '/' + i.neighbors.length);
    });
    ctx.out.lines(lines);
  }

  function role(n) { return n.role === 'DR' ? '  (Designated Router)' : (n.role === 'BDR' ? '  (Backup Designated Router)' : ''); }
  function ridOf(entry, ctx) { return ctx.lab.ospfv3RouterId(entry.router); }

  function detail(ctx, i, info, now) {
    var st = ctx.lab.iface(i.name);
    var lines = [
      i.name + ' is ' + st.status + ', line protocol is ' + st.protocol,
      '  Link Local Address ' + f(i.ll) + ', Interface ID ' + i.ifIndex,
      '  Area ' + i.area + ', Process ID ' + i.pid + ', Instance ID 0, Router ID ' + info.rid,
      '  Network Type ' + (i.type === 'point-to-point' ? 'POINT_TO_POINT' : i.type.toUpperCase()) + ', Cost: ' + i.cost
    ];
    if (i.loop) return lines;
    var state = i.state === 'P2P' ? 'POINT_TO_POINT' : i.state;
    lines.push('  Transmit Delay is 1 sec, State ' + state + (i.type === 'point-to-point' ? '' : ', Priority ' + i.priority));
    if (i.type !== 'point-to-point') {
      lines.push(i.dr ? '  Designated Router (ID) ' + ridOf(i.dr, ctx) + ', local address ' + f(i.dr.ll) : '  No designated router on this network');
      lines.push(i.bdr ? '  Backup Designated router (ID) ' + ridOf(i.bdr, ctx) + ', local address ' + f(i.bdr.ll) : '  No backup designated router on this network');
    }
    lines.push('  Timer intervals configured, Hello ' + i.hello + ', Dead ' + i.dead + ', Wait ' + i.dead + ', Retransmit 5');
    lines.push(i.passive ? '    No Hellos (Passive interface)' : '    Hello due in ' + seconds(i.hello - (Math.floor(now / 1000) % i.hello)));
    var full = i.neighbors.filter(function (n) { return n.state === 'FULL'; });
    lines.push('  Graceful restart helper support enabled', '  Index 1/1/1, flood queue length 0', '  Next 0x0(0)/0x0(0)/0x0(0)',
      '  Last flood scan length is 1, maximum is 1', '  Last flood scan time is 0 msec, maximum is 0 msec',
      '  Neighbor Count is ' + i.neighbors.length + ', Adjacent neighbor count is ' + full.length);
    full.forEach(function (n) { lines.push('    Adjacent with neighbor ' + n.rid + role(n)); });
    lines.push('  Suppress hello for 0 neighbor(s)');
    return lines;
  }

  function interfaces(ctx) {
    var view = ctx.lab.ospfv3();
    if (!view.info) return;
    var wanted = ctx.args.if;
    var lines = [];
    view.info.ifaces.filter(function (i) { return !wanted || i.name === wanted; }).forEach(function (i) { lines = lines.concat(detail(ctx, i, view.info, view.now)); });
    ctx.out.lines(lines);
  }

  function summary(ctx) {
    var info = ctx.lab.ospfv3().info;
    if (!info) return;
    var areas = [];
    info.ifaces.forEach(function (i) { if (areas.indexOf(i.area) === -1) areas.push(i.area); });
    var lines = [
      ' Routing Process "ospfv3 ' + info.pid + '" with ID ' + info.rid,
      ' Supports NSSA (compatible with RFC 3101)', ' Event-log disabled',
      ' It is an autonomous system boundary router: ' + (info.originates ? 'yes' : 'no')].concat(info.abr ? [' It is an area border router'] : [], [
      ' Router is not originating router-LSAs with maximum metric',
      ' Initial SPF schedule delay 5000 msecs', ' Minimum hold time between two consecutive SPFs 10000 msecs',
      ' Maximum wait time between two consecutive SPFs 10000 msecs', ' Minimum LSA interval 5 secs', ' Minimum LSA arrival 1000 msecs',
      ' LSA group pacing timer 240 secs', ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs',
      ' Number of external LSA 0. Checksum Sum 0x000000', ' Number of areas in this router is ' + areas.length + '. ' + areas.length + ' normal 0 stub 0 nssa',
      ' Graceful restart helper support enabled', ' Reference bandwidth unit is ' + ctx.config.ospfv3.refBw + ' mbps'
    ]);
    areas.forEach(function (a) {
      var count = info.ifaces.filter(function (i) { return i.area === a; }).length;
      lines.push('    Area ' + (a === 0 ? 'BACKBONE(0)' : a), '        Number of interfaces in this area is ' + count, '        SPF algorithm executed 1 times', '        Number of LSA 1. Checksum Sum 0x000000');
    });
    ctx.out.lines(lines);
  }

  function protocols(ctx) {
    var info = ctx.lab.ospfv3().info;
    var lines = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"'];
    if (info) {
      var areas = [];
      info.ifaces.forEach(function (i) { if (areas.indexOf(i.area) === -1) areas.push(i.area); });
      lines.push('IPv6 Routing Protocol is "ospf ' + info.pid + '"', '  Router ID ' + info.rid, '  Number of areas: ' + areas.length + ' normal, 0 stub, 0 nssa', '  Interfaces (Area ' + (areas[0] === undefined ? 0 : areas[0]) + '):');
      areas.forEach(function (a, n) {
        if (n > 0) lines.push('  Interfaces (Area ' + a + '):');
        info.ifaces.filter(function (i) { return i.area === a; }).forEach(function (i) { lines.push('    ' + i.name); });
      });
      lines.push('  Redistribution:', '    None');
    }
    ctx.out.lines(lines);
  }

  return [
    spec('show.ipv6.ospf.neighbor', 'show ipv6 ospf neighbor', { neighbor: 'Neighbor list' }, neighbors),
    spec('show.ipv6.ospf.interface.brief', 'show ipv6 ospf interface brief', { interface: 'Interface information', brief: 'Brief summary of OSPF interface information' }, brief),
    spec('show.ipv6.ospf.interface', 'show ipv6 ospf interface [<interface:if>]', { interface: 'Interface information', '<interface:if>': 'Interface name' }, interfaces),
    spec('show.ipv6.ospf', 'show ipv6 ospf', {}, summary),
    { id: 'show.ipv6.protocols', modes: MODES, altScope: { protocols: ROUTER }, syntax: 'show ipv6 protocols', pipe: true, help: Object.assign({}, BASE, { protocols: 'IPv6 Routing Protocol Process' }), run: protocols }
  ];
});