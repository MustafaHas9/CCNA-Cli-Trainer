// src/commands/show/eigrp.js - "show ip eigrp neighbors | interfaces | topology". [P4-33]
CT.define('commands/show/eigrp', ['util/text', 'model/ifname'], function (text, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var HELP = { ip: 'IP information', eigrp: 'IP-EIGRP show commands', neighbors: 'IP-EIGRP neighbors', interfaces: 'IP-EIGRP interfaces', topology: 'IP-EIGRP Topology Table' };

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms) { var s = Math.floor(ms / 1000); return two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); }

  function spec(id, syntax, run) {
    return { id: id, modes: MODES, altScope: { eigrp: { deviceKinds: ['router'] } }, syntax: syntax, pipe: true, help: HELP, run: run };
  }

  function neighbors(ctx) {
    var info = ctx.lab.eigrp().info;
    if (!info) return;
    var lines = ['EIGRP-IPv4 Neighbors for AS(' + info.as + ')', 'H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'];
    info.neighbors.forEach(function (n, i) {
      var hold = n.hold - (Math.floor((n.upFor || 0) / 1000) % n.hello);
      lines.push(text.columns([String(i), n.address, ifname.short(n.iface, ctx.profile), String(hold), clock(n.upFor || 0), '1', '200', '0', String(i + 3)], [4, 24, 23, 5, 9, 6, 5, 3, 3]).replace(/\s+$/, ''));
    });
    if (info.neighbors.length) ctx.out.lines(lines);
    else ctx.out.lines(['EIGRP-IPv4 Neighbors for AS(' + info.as + ')']);
  }

  function interfaces(ctx) {
    var info = ctx.lab.eigrp().info;
    if (!info) return;
    var lines = ['EIGRP-IPv4 Interfaces for AS(' + info.as + ')', '                              Xmit Queue   PeerQ        Mean   Pacing Time   Multicast    Pending', 'Interface              Peers  Un/Reliable  Un/Reliable  SRTT   Un/Reliable   Flow Timer   Routes'];
    info.ifaces.forEach(function (i) {
      if (i.passive) return;
      var peers = i.peers.length;
      lines.push(text.columns([ifname.short(i.name, ctx.profile), String(peers), '0/0', '0/0', peers ? '1' : '0', '0/' + (peers ? '1' : '0'), peers ? '50' : '0', '0'], [23, 7, 13, 13, 7, 14, 13, 8]).replace(/\s+$/, ''));
    });
    ctx.out.lines(lines);
  }

  function topology(ctx) {
    var info = ctx.lab.eigrp().info;
    if (!info) return;
    var lines = ['EIGRP-IPv4 Topology Table for AS(' + info.as + ')/ID(' + info.rid + ')', '', 'Codes: P - Passive, A - Active, U - Update, Q - Query, R - Reply,', '       r - reply Status, s - sia Status ', ''];
    var plen = function (mask) { return mask.split('.').reduce(function (n, o) { return n + Number(o).toString(2).replace(/0/g, '').length; }, 0); };
    info.topology.slice().sort(function (a, b) { return a.network < b.network ? -1 : a.network > b.network ? 1 : 0; }).forEach(function (t) {
      lines.push('P ' + t.network + '/' + plen(t.mask) + ', ' + t.successors + ' successors, FD is ' + t.fd);
      t.vias.forEach(function (v) {
        if (v.connected) lines.push('        via Connected, ' + v.iface);
        else lines.push('        via ' + v.via + ' (' + v.metric + '/' + v.rd + '), ' + v.iface);
      });
    });
    ctx.out.lines(lines);
  }

  return [
    spec('show.ip.eigrp.neighbors', 'show ip eigrp neighbors', neighbors),
    spec('show.ip.eigrp.interfaces', 'show ip eigrp interfaces', interfaces),
    spec('show.ip.eigrp.topology', 'show ip eigrp topology', topology)
  ];
});