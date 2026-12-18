// src/commands/show/bgp.js - "show ip bgp", "show ip bgp summary" and "show ip bgp neighbors". [P4-34]
CT.define('commands/show/bgp', ['util/text', 'util/ip'], function (text, ip) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var HELP = { ip: 'IP information', bgp: 'BGP information', summary: 'Summary of BGP neighbor status', neighbors: 'Detailed information on TCP and BGP neighbor connections', '<ipv4:peer>': 'Neighbor to display information about' };

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms) { var s = Math.floor(ms / 1000); return two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); }

  function spec(id, syntax, run) { return { id: id, modes: MODES, altScope: { bgp: { deviceKinds: ['router'] } }, syntax: syntax, pipe: true, help: HELP, run: run }; }

  function summary(ctx) {
    var info = ctx.lab.bgp().info;
    if (!info) return;
    var count = info.table.length;
    var lines = [
      'BGP router identifier ' + info.rid + ', local AS number ' + info.as,
      'BGP table version is ' + (count + 1) + ', main routing table version ' + (count + 1),
      count + ' network entries using ' + count * 144 + ' bytes of memory',
      count + ' path entries using ' + count * 80 + ' bytes of memory',
      '', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd'
    ];
    info.neighbors.forEach(function (n) {
      var up = n.state === 'Established';
      var msgs = up ? String(Math.floor(n.upFor / 60000) + 4) : '0';
      lines.push(text.padRight(n.ip, 16) + '4' + text.padLeft(String(n.remoteAs), 12) + text.padLeft(msgs, 8) + text.padLeft(msgs, 8) + text.padLeft(up ? String(count + 1) : '0', 9) + text.padLeft('0', 5) + text.padLeft('0', 5) + ' ' + text.padRight(up ? clock(n.upFor) : 'never', 9) + ' ' + (up ? n.prefixes : n.state));
    });
    ctx.out.lines(lines);
  }

  function table(ctx) {
    var info = ctx.lab.bgp().info;
    if (!info) return;
    if (!info.table.length) return;
    var lines = [
      'BGP table version is ' + (info.table.length + 1) + ', local router ID is ' + info.rid,
      'Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,',
      '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter, ',
      '              x best-external, a additional-path, c RIB-compressed, ',
      'Origin codes: i - IGP, e - EGP, ? - incomplete', 'RPKI validation codes: V valid, I invalid, N Not found', '',
      '     Network          Next Hop            Metric LocPrf Weight Path'
    ];
    info.table.forEach(function (r) {
      var status = (r.valid ? '*' : ' ') + (r.best ? '>' : ' ') + (r.from === 'ibgp' ? 'i' : ' ');
      var net = r.network + (r.mask === classful(r.network) ? '' : '/' + ip.maskToPrefix(r.mask));
      var locPrf = r.from === 'ibgp' ? '100' : '';
      lines.push(status + ' ' + text.padRight(net, 17) + text.padRight(r.nextHop, 20) + text.padLeft('0', 6) + ' ' + text.padLeft(locPrf, 6) + ' ' + text.padLeft(String(r.weight), 6) + ' ' + (r.asPath.length ? r.asPath.join(' ') + ' ' : '') + 'i');
    });
    ctx.out.lines(lines);
  }

  function classful(network) { var f = parseInt(network.split('.')[0], 10); return f < 128 ? '255.0.0.0' : f < 192 ? '255.255.0.0' : '255.255.255.0'; }

  function neighbors(ctx) {
    var info = ctx.lab.bgp().info;
    if (!info) return;
    var list = info.neighbors.filter(function (n) { return !ctx.args.peer || n.ip === ctx.args.peer; });
    if (ctx.args.peer && !list.length) { ctx.out.print('% No such neighbor'); return; }
    var lines = [];
    list.forEach(function (n) {
      var up = n.state === 'Established';
      lines.push('BGP neighbor is ' + n.ip + ',  remote AS ' + n.remoteAs + ', ' + (n.ebgp ? 'external' : 'internal') + ' link');
      if (n.description) lines.push(' Description: ' + n.description);
      lines.push('  BGP version 4, remote router ID ' + (up ? n.remoteRid : '0.0.0.0'));
      lines.push('  BGP state = ' + n.state + (up ? ', up for ' + clock(n.upFor) : ''));
      lines.push('  Last read 00:00:07, last write 00:00:07, hold time is 180, keepalive interval is 60 seconds');
      if (up) lines.push('  Local host: ' + n.src + ', Local port: 179', '  Prefixes received: ' + n.prefixes);
      lines.push('');
    });
    ctx.out.lines(lines);
  }

  return [
    spec('show.ip.bgp.summary', 'show ip bgp summary', summary),
    spec('show.ip.bgp.neighbors', 'show ip bgp neighbors [<ipv4:peer>]', neighbors),
    spec('show.ip.bgp', 'show ip bgp', table)
  ];
});