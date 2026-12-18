// src/sim/eigrp.js - classic EIGRP: which interfaces run it, who becomes neighbours, and the routes DUAL would install
// (successors by composite metric with the default K values; feasible successors are listed in the topology table).
// Computed from configuration and cabling alone, like sim/ospf.js. [P4-33]
CT.define('sim/eigrp', ['sim/l2-domain', 'model/config', 'util/ip'], function (l2, modelConfig, ip) {
  'use strict';

  var AD = 90;
  var MAX_DEPTH = 8;
  var cache = { lab: null, derived: null, result: null };

  function classfulWildcard(address) {
    var first = parseInt(address.split('.')[0], 10);
    return first < 128 ? '0.255.255.255' : first < 192 ? '0.0.255.255' : '0.0.0.255';
  }

  function covered(address, n) {
    var w = ip.parse(n.wildcard || classfulWildcard(n.network));
    return (((ip.parse(address) & ~w) >>> 0) === ((ip.parse(n.network) & ~w) >>> 0));
  }

  // Composite metric with K1 = K3 = 1: 256 * (10^7 / lowest bandwidth in kbps + total delay in tens of microseconds).
  function metricOf(minBw, delayUs) { return 256 * (Math.floor(10000000 / minBw) + Math.floor(delayUs / 10)); }

  function interfacesOf(lab, derived, id) {
    var device = lab.devices[id];
    var proc = device.running.eigrp;
    var out = [];
    if (!proc) return out;
    l2.l3Ifaces(lab, derived, id).forEach(function (e) {
      var cfg = device.running.interfaces[e.iface];
      if (!cfg) return;
      if (!proc.networks.some(function (n) { return covered(e.ip, n); })) return;
      var loop = modelConfig.isLoopback(e.iface);
      var parent = derived[id][modelConfig.parentOf(e.iface)];
      var speed = loop ? 8000 : (parent && parent.oper ? parent.oper.speed : 1000);
      var passive = proc.passiveDefault ? proc.nonPassive.indexOf(e.iface) === -1 : proc.passive.indexOf(e.iface) !== -1;
      out.push({
        router: id, name: e.iface, ip: e.ip, mask: e.mask, loop: loop, passive: passive && !loop,
        subnet: ip.network(e.ip, e.mask), subnetMask: e.mask,
        bw: cfg.bandwidth || speed * 1000,
        delay: cfg.delay ? cfg.delay * 10 : (loop ? 5000 : (speed >= 1000 ? 10 : 100)),
        peers: [], neighbors: []
      });
    });
    return out;
  }

  function routerIdOf(lab, derived, id) {
    var proc = lab.devices[id].running.eigrp;
    if (proc.routerId) return proc.routerId;
    var best = null;
    function higher(address, soFar) { return soFar === null || ip.parse(address) > ip.parse(soFar) ? address : soFar; }
    var up = l2.l3Ifaces(lab, derived, id);
    up.filter(function (e) { return modelConfig.isLoopback(e.iface); }).forEach(function (e) { best = higher(e.ip, best); });
    if (best !== null) return best;
    up.forEach(function (e) { best = higher(e.ip, best); });
    return best;
  }

  function compute(lab, derived) {
    if (cache.lab === lab && cache.derived === derived) return cache.result;
    var info = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!modelConfig.canRoute(device) || !device.running.eigrp) return;
      info[id] = { id: id, as: device.running.eigrp.as, rid: routerIdOf(lab, derived, id), ifaces: interfacesOf(lab, derived, id), routes: [], neighbors: [], topology: [] };
    });
    var ids = Object.keys(info);
    function ifaceOf(router, name) { return info[router] ? info[router].ifaces.filter(function (i) { return i.name === name; })[0] : null; }

    // Hellos: both sides must be non-passive, in the same AS and on the same subnet.
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.passive || a.loop) return;
        l2.endpointsFrom(lab, derived, { device: id, iface: a.name }).forEach(function (e) {
          var b = e.device !== id && !!info[e.device] && ifaceOf(e.device, e.iface);
          if (!b || b.passive || b.loop) return;
          if (info[e.device].as !== info[id].as || a.subnet !== b.subnet || a.subnetMask !== b.subnetMask) return;
          a.peers.push(b);
          info[id].neighbors.push({ address: b.ip, iface: a.name, rid: info[e.device].rid, router: e.device, hold: 15, hello: 5 });
        });
      });
    });

    // Every router's connected prefixes covered by a network statement are originated.
    var origins = {}; // 'net/mask' -> [{ router, iface }]
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (i) {
        var k = i.subnet + '/' + i.subnetMask;
        (origins[k] || (origins[k] = [])).push({ router: id, iface: i });
      });
    });

    ids.forEach(function (source) { solve(info, ids, source, origins); });
    cache = { lab: lab, derived: derived, result: info };
    return info;
  }

  function solve(info, ids, source, origins) {
    var mine = {};
    info[source].ifaces.forEach(function (i) { mine[i.subnet + '/' + i.subnetMask] = i; });
    var me = info[source];
    Object.keys(origins).forEach(function (k) {
      var list = origins[k].filter(function (o) { return o.router !== source; });
      var first = k.split('/');
      var paths = [];
      if (mine[k]) {
        // connected: the topology table shows it with its own metric
        var c = mine[k];
        me.topology.push({ network: first[0], mask: first[1], fd: metricOf(c.bw, c.delay), vias: [{ connected: true, iface: c.name, metric: metricOf(c.bw, c.delay), rd: 0, successor: true }], successors: 1 });
        return;
      }
      list.forEach(function (o) {
        // simple paths from the source to the origin, collecting the interfaces whose bandwidth and delay count
        function walk(router, seen, hops, ifaces) {
          if (hops.length > MAX_DEPTH) return;
          info[router].ifaces.forEach(function (a) {
            a.peers.forEach(function (b) {
              if (seen.indexOf(b.router) !== -1) return;
              var nextHops = hops.concat([{ iface: a.name, via: b.ip, router: router }]);
              var nextIfaces = ifaces.concat([a]);
              if (b.router === o.router) { paths.push({ hops: nextHops, ifaces: nextIfaces, origin: o.iface }); return; }
              walk(b.router, seen.concat([b.router]), nextHops, nextIfaces);
            });
          });
        }
        walk(source, [source], [], []);
      });
      var scored = paths.map(function (p) {
        var all = p.ifaces.concat([p.origin]);
        var tail = p.ifaces.slice(1).concat([p.origin]);
        function score(set) { return metricOf(Math.min.apply(null, set.map(function (i) { return i.bw; })), set.reduce(function (n, i) { return n + i.delay; }, 0)); }
        return { first: p.hops[0], metric: score(all), rd: score(tail) };
      });
      if (!scored.length) return;
      var best = Math.min.apply(null, scored.map(function (s) { return s.metric; }));
      var byVia = {};
      scored.forEach(function (s) {
        var key = s.first.iface + '|' + s.first.via;
        if (!byVia[key] || s.metric < byVia[key].metric) byVia[key] = s;
      });
      var vias = Object.keys(byVia).map(function (key) { return byVia[key]; })
        .filter(function (s) { return s.metric === best || s.rd < best; })
        .map(function (s) { return { via: s.first.via, iface: s.first.iface, metric: s.metric, rd: s.rd, successor: s.metric === best }; })
        .sort(function (x, y) { return x.metric - y.metric; });
      var succ = vias.filter(function (v) { return v.successor; });
      me.topology.push({ network: first[0], mask: first[1], fd: best, vias: vias, successors: succ.length });
      me.routes.push({ network: first[0], mask: first[1], metric: best, hops: succ.slice(0, 4).map(function (v) { return { iface: v.iface, via: v.via }; }) });
    });
  }

  return { compute: compute, AD: AD, metricOf: metricOf };
});