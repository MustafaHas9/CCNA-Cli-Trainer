// src/commands/show/ospf.js — "show ip ospf ...", "show ip protocols". [P4-08]
CT.define('commands/show/ospf', ['util/text', 'util/ip', 'model/ifname'], function (text, ip, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var SCOPE = { route: null };
  var IP_HELP = { ip: 'IP information', ospf: 'OSPF information' };

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms) {
    var s = Math.floor(ms / 1000);
    return two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
  }
  function seconds(n) { return '00:00:' + two(n); }

  function spec(id, syntax, help, run) {
    return { id: id, modes: MODES, altScope: { ospf: { deviceKinds: ['router'] } }, syntax: syntax, pipe: true, help: Object.assign({}, IP_HELP, help), run: run };
  }

  function neighbors(ctx) {
    var view = ctx.lab.ospf();
    if (!view.info || !view.info.neighbors.length) return;
    var lines = ['Neighbor ID     Pri   State           Dead Time   Address         Interface'];
    view.info.neighbors.forEach(function (n) {
      var state = n.state + '/' + (n.role === '-' ? '  -' : n.role);
      var left = n.dead - (Math.floor(view.now / 1000) % n.hello);
      lines.push(text.padRight(n.rid, 16) + text.padLeft(String(n.priority), 3) + '   ' + text.padRight(state, 16) +
        text.padRight(seconds(left), 12) + text.padRight(n.address, 16) + n.iface);
    });
    ctx.out.lines(lines);
  }

  var STATE_BRIEF = { DR: 'DR', BDR: 'BDR', DROTHER: 'DROTH', P2P: 'P2P', LOOP: 'LOOP', DOWN: 'DOWN' };

  function brief(ctx) {
    var info = ctx.lab.ospf().info;
    if (!info) return;
    var lines = ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'];
    info.ifaces.forEach(function (i) {
      var full = i.neighbors.filter(function (n) { return n.state === 'FULL'; }).length;
      lines.push(text.columns([ifname.short(i.name, ctx.profile), String(info.pid), String(i.area), i.ip + '/' + ip.maskToPrefix(i.mask), String(i.cost), STATE_BRIEF[i.state]], [13, 6, 16, 19, 6, 6]) + full + '/' + i.neighbors.length);
    });
    ctx.out.lines(lines);
  }

  function role(n) { return n.role === 'DR' ? '  (Designated Router)' : (n.role === 'BDR' ? '  (Backup Designated Router)' : ''); }

  function detail(ctx, i, info, now) {
    var st = ctx.lab.iface(i.name);
    var lines = [
      i.name + ' is ' + st.status + ', line protocol is ' + st.protocol,
      '  Internet Address ' + i.ip + '/' + ip.maskToPrefix(i.mask) + ', Area ' + i.area + ', Attached via ' + (i.how === 'interface' ? 'Interface Enable' : 'Network Statement'),
      '  Process ID ' + info.pid + ', Router ID ' + info.rid + ', Network Type ' + (i.type === 'point-to-point' ? 'POINT_TO_POINT' : i.type.toUpperCase()) + ', Cost: ' + i.cost,
      '  Topology-MTID    Cost    Disabled    Shutdown      Topology Name',
      '        0           ' + i.cost + '         no          no            Base'
    ];
    if (i.loop) return lines.concat(['  Loopback interface is treated as a stub Host']);
    var state = i.state === 'P2P' ? 'POINT_TO_POINT' : i.state;
    lines.push('  Transmit Delay is 1 sec, State ' + state + (i.type === 'point-to-point' ? '' : ', Priority ' + i.priority));
    if (i.type !== 'point-to-point') {
      lines.push(i.dr ? '  Designated Router (ID) ' + ridOf(i.dr, ctx) + ', Interface address ' + i.dr.ip : '  No designated router on this network');
      lines.push(i.bdr ? '  Backup Designated router (ID) ' + ridOf(i.bdr, ctx) + ', Interface address ' + i.bdr.ip : '  No backup designated router on this network');
    }
    lines.push('  Timer intervals configured, Hello ' + i.hello + ', Dead ' + i.dead + ', Wait ' + i.dead + ', Retransmit 5',
      '    oob-resync timeout ' + i.dead);
    lines.push(i.passive ? '    No Hellos (Passive interface)' : '    Hello due in ' + seconds(i.hello - (Math.floor(now / 1000) % i.hello)));
    var full = i.neighbors.filter(function (n) { return n.state === 'FULL'; });
    lines.push('  Supports Link-local Signaling (LLS)', '  Cisco NSF helper support enabled', '  IETF NSF helper support enabled',
      '  Index 1/1, flood queue length 0', '  Next 0x0(0)/0x0(0)', '  Last flood scan length is 1, maximum is 1',
      '  Last flood scan time is 0 msec, maximum is 0 msec',
      '  Neighbor Count is ' + i.neighbors.length + ', Adjacent neighbor count is ' + full.length);
    full.forEach(function (n) { lines.push('    Adjacent with neighbor ' + n.rid + role(n)); });
    lines.push('  Suppress hello for 0 neighbor(s)');
    return lines;
  }

  // The router ID of the router that owns an interface entry.
  function ridOf(entry, ctx) { return ctx.lab.ospfRouterId(entry.router); }

  function interfaces(ctx) {
    var view = ctx.lab.ospf();
    if (!view.info) return;
    var wanted = ctx.args.if;
    var lines = [];
    view.info.ifaces.filter(function (i) { return !wanted || i.name === wanted; }).forEach(function (i) { lines = lines.concat(detail(ctx, i, view.info, view.now)); });
    ctx.out.lines(lines);
  }

  function summary(ctx) {
    var info = ctx.lab.ospf().info;
    if (!info) return;
    var areas = [];
    info.ifaces.forEach(function (i) { if (areas.indexOf(i.area) === -1) areas.push(i.area); });
    var lines = [
      ' Routing Process "ospf ' + info.pid + '" with ID ' + info.rid,
      ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Supports Link-local Signaling (LLS)',
      ' Supports area transit capability',
      ' Supports NSSA (compatible with RFC 3101)'].concat(info.abr ? [' It is an area border router'] : [], info.originates ? [' It is an autonomous system boundary router'] : [], [
      ' Router is not originating router-LSAs with maximum metric',
      ' Initial SPF schedule delay 5000 msecs', ' Minimum hold time between two consecutive SPFs 10000 msecs',
      ' Maximum wait time between two consecutive SPFs 10000 msecs', ' Incremental-SPF disabled',
      ' Minimum LSA interval 5 secs', ' Minimum LSA arrival 1000 msecs', ' LSA group pacing timer 240 secs',
      ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs',
      ' Number of external LSA 0. Checksum Sum 0x000000', ' Number of opaque AS LSA 0. Checksum Sum 0x000000',
      ' Number of DCbitless external and opaque AS LSA 0', ' Number of DoNotAge external and opaque AS LSA 0',
      ' Number of areas in this router is ' + areas.length + '. ' + (areas.length - info.stubAreas.length) + ' normal ' + (info.stubAreas.length - info.nssaAreas.length) + ' stub ' + info.nssaAreas.length + ' nssa',
      ' Number of areas transit capable is 0', ' External flood list length 0',
      ' IETF NSF helper support enabled', ' Cisco NSF helper support enabled',
      ' Reference bandwidth unit is ' + ctx.config.ospf.refBw + ' mbps'
    ]);
    areas.forEach(function (a) {
      var count = info.ifaces.filter(function (i) { return i.area === a; }).length;
      lines.push('    Area ' + (a === 0 ? 'BACKBONE(0)' : a), '        Number of interfaces in this area is ' + count,
        '        Area has no authentication');
      var cfg = (ctx.config.ospf.areas || {})[a];
      if (cfg && cfg.stub) lines.push('        It is a stub area' + (cfg.stub === 'no-summary' ? ', no summary LSA in this area' : ''), info.abr ? '        generates stub default route with cost 1' : '        This router does not generate a stub default route');
      if (cfg && cfg.nssa) {
        lines.push('        It is a NSSA area' + (cfg.nssa === 'no-summary' ? ', no summary LSA in this area' : ''));
        if (info.abr) lines.push('        Perform type-7/type-5 LSA translation');
        if (info.abr && cfg.nssaDefault) lines.push('        generates NSSA default route with cost 1');
      }
      lines.push('        Area ranges are');
      ((cfg && cfg.ranges) || []).forEach(function (r) { lines.push('            ' + r.network + '/' + ip.maskToPrefix(r.mask) + ' Active(1) ' + (r.notAdvertise ? 'DoNotAdvertise' : 'Advertise')); });
    });
    ctx.out.lines(lines);
  }

  function borderRouters(ctx) {
    var info = ctx.lab.ospf().info;
    if (!info) return;
    var byRouter = {};
    var order = [];
    info.borders.forEach(function (b) {
      var rid = ctx.lab.ospfRouterId(b.router);
      if (!byRouter[rid]) { byRouter[rid] = { rid: rid, kinds: [], b: b }; order.push(rid); }
      if (byRouter[rid].kinds.indexOf(b.kind) === -1) byRouter[rid].kinds.push(b.kind);
      if (b.intra) byRouter[rid].b = b;
    });
    var lines = ['', 'OSPF Process ' + info.pid + ' internal Routing Table', '', 'Codes: i - Intra-area route, I - Inter-area route', ''];
    order.forEach(function (rid) {
      var e = byRouter[rid];
      var h = e.b.hops[0];
      lines.push((e.b.intra ? 'i' : 'I') + ' ' + rid + ' [' + e.b.cost + '] via ' + h.via + ', ' + h.iface + ', ' + e.kinds.join('/') + ', Area ' + (e.b.area === undefined ? 0 : e.b.area) + ', SPF 1');
    });
    ctx.out.lines(lines.concat(['']));
  }

  function protocols(ctx) {
    eigrpProtocols(ctx);
    ospfProtocols(ctx);
  }

  function eigrpProtocols(ctx) {
    var p = ctx.config.eigrp;
    var info = p && ctx.lab.eigrp().info;
    if (!p || !info) return;
    var lines = [
      '', 'Routing Protocol is "eigrp ' + p.as + '"',
      '  Outgoing update filter list for all interfaces is not set',
      '  Incoming update filter list for all interfaces is not set',
      '  Default networks flagged in outgoing updates',
      '  Default networks accepted from incoming updates',
      '  EIGRP-IPv4 Protocol for AS(' + p.as + ')',
      '    Metric weight K1=1, K2=0, K3=1, K4=0, K5=0',
      '    NSF-aware route hold timer is 240',
      '    Router-ID: ' + info.rid,
      '    Topology : 0 (base)',
      '      Active Timer: 3 min',
      '      Distance: internal 90 external 170',
      '      Maximum path: ' + p.maxPaths,
      '      Maximum hopcount 100',
      '      Maximum metric variance ' + p.variance,
      '',
      '  Automatic Summarization: ' + (p.autoSummary ? 'enabled' : 'disabled'),
      '  Maximum path: ' + p.maxPaths,
      '  Routing for Networks:'
    ];
    p.networks.forEach(function (n) { lines.push('    ' + n.network + (n.wildcard ? '/' + ip.maskToPrefix(ip.format((~ip.parse(n.wildcard)) >>> 0)) : '')); });
    var passive = info.ifaces.filter(function (i) { return i.passive; });
    if (passive.length) { lines.push('  Passive Interface(s):'); passive.forEach(function (i) { lines.push('    ' + ifname.short(i.name, ctx.profile)); }); }
    lines.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
    var seen = {};
    info.neighbors.forEach(function (n) {
      if (seen[n.address]) return;
      seen[n.address] = true;
      lines.push('    ' + text.padRight(n.address, 16) + text.padLeft('90', 8) + '      ' + clock(n.upFor || 0));
    });
    lines.push('  Distance: internal 90 external 170', '');
    ctx.out.lines(lines);
  }

  function ospfProtocols(ctx) {
    var view = ctx.lab.ospf();
    var info = view.info;
    var p = ctx.config.ospf;
    if (!info || !p) return;
    var areas = [];
    info.ifaces.forEach(function (i) { if (areas.indexOf(i.area) === -1) areas.push(i.area); });
    var lines = [
      '', 'Routing Protocol is "ospf ' + p.pid + '"',
      '  Outgoing update filter list for all interfaces is not set',
      '  Incoming update filter list for all interfaces is not set',
      '  Router ID ' + info.rid,
      '  Number of areas in this router is ' + areas.length + '. ' + areas.length + ' normal 0 stub 0 nssa',
      '  Maximum path: 4', '  Routing for Networks:'
    ];
    p.networks.forEach(function (n) { lines.push('    ' + n.network + ' ' + n.wildcard + ' area ' + n.area); });
    var explicit = info.ifaces.filter(function (i) { return i.how === 'interface'; });
    if (explicit.length) {
      lines.push('  Routing on Interfaces Configured Explicitly (Area ' + explicit[0].area + '):');
      explicit.forEach(function (i) { lines.push('    ' + i.name); });
    }
    var passive = info.ifaces.filter(function (i) { return i.passive; });
    if (passive.length) {
      lines.push('  Passive Interface(s):');
      passive.forEach(function (i) { lines.push('    ' + i.name); });
    }
    lines.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
    var seen = {};
    info.neighbors.forEach(function (n) {
      if (seen[n.rid]) return;
      seen[n.rid] = true;
      lines.push('    ' + text.padRight(n.rid, 16) + text.padLeft('110', 8) + '      ' + clock(n.upFor || 0));
    });
    lines.push('  Distance: (default is 110)', '');
    ctx.out.lines(lines);
  }

  return [
    spec('show.ip.ospf.neighbor', 'show ip ospf neighbor', { neighbor: 'Neighbor list' }, neighbors),
    spec('show.ip.ospf.interface.brief', 'show ip ospf interface brief', { interface: 'Interface information', brief: 'Brief summary of OSPF interface information' }, brief),
    spec('show.ip.ospf.interface', 'show ip ospf interface [<interface:if>]', { interface: 'Interface information', '<interface:if>': 'Interface name' }, interfaces),
    spec('show.ip.ospf.border-routers', 'show ip ospf border-routers', { 'border-routers': 'Border and Boundary Router Information' }, borderRouters),
    spec('show.ip.ospf', 'show ip ospf', {}, summary),
    {
      id: 'show.ip.protocols', modes: MODES, altScope: { protocols: { deviceKinds: ['router'] } }, syntax: 'show ip protocols', pipe: true,
      help: { ip: 'IP information', protocols: 'IP routing protocol process parameters and statistics' }, run: protocols
    }
  ];
});
