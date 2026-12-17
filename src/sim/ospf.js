// src/sim/ospf.js — OSPFv2: which interfaces run it, who becomes neighbours, DR/BDR, and the routes SPF would install.
// Computed from configuration and cabling alone, so it is always converged. One process, intra-area routes and
// an external default route; no inter-area (ABR) routes. [P4-08]
CT.define('sim/ospf', ['sim/l2-domain', 'model/config', 'util/ip'], function (l2, modelConfig, ip) {
  'use strict';

  var AD = 110;
  var cache = { lab: null, derived: null, result: null };

  function wildcardMatch(address, network, wildcard) {
    var w = ip.parse(wildcard);
    return (((ip.parse(address) & ~w) >>> 0) === ((ip.parse(network) & ~w) >>> 0));
  }

  // The interfaces that run OSPF on one router, in profile order.
  function interfacesOf(lab, derived, id) {
    var device = lab.devices[id];
    var proc = device.running.ospf;
    var out = [];
    if (!proc) return out;
    l2.l3Ifaces(lab, derived, id).forEach(function (e) {
      var cfg = device.running.interfaces[e.iface];
      var ospf = cfg.ospf;
      if (!ospf) return;
      var area = null;
      var how = null;
      if (ospf.area !== null) { area = ospf.area; how = 'interface'; }
      else {
        proc.networks.some(function (n) {
          if (!wildcardMatch(e.ip, n.network, n.wildcard)) return false;
          area = n.area;
          how = 'network';
          return true;
        });
      }
      if (area === null) return;
      var loop = modelConfig.isLoopback(e.iface);
      var parent = derived[id][modelConfig.parentOf(e.iface)];
      var speed = loop ? 8000 : (parent && parent.oper ? parent.oper.speed : 1000);
      var passive = proc.passiveDefault ? proc.nonPassive.indexOf(e.iface) === -1 : proc.passive.indexOf(e.iface) !== -1;
      var hello = ospf.hello === null ? 10 : ospf.hello;
      out.push({
        router: id, name: e.iface, ip: e.ip, mask: e.mask, area: area, how: how, loop: loop,
        passive: passive && !loop, type: ospf.network || (loop ? 'loopback' : 'broadcast'),
        cost: ospf.cost === null ? Math.max(1, Math.floor(proc.refBw / speed)) : ospf.cost,
        priority: ospf.priority, hello: hello, dead: ospf.dead === null ? hello * 4 : ospf.dead,
        subnet: loop ? e.ip : ip.network(e.ip, e.mask), subnetMask: loop ? '255.255.255.255' : e.mask,
        peers: [], neighbors: [], state: 'DOWN', segment: null
      });
    });
    return out;
  }

  function routerIdOf(lab, derived, id) {
    var proc = lab.devices[id].running.ospf;
    if (proc.routerId) return proc.routerId;
    var best = null;
    function higher(address, bestSoFar) { return bestSoFar === null || ip.parse(address) > ip.parse(bestSoFar) ? address : bestSoFar; }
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
      if (device.profile.kind !== 'router' || !device.running.ospf) return;
      var proc = device.running.ospf;
      var statics = device.running.ip.routes || [];
      var hasDefault = statics.some(function (r) { return r.network === '0.0.0.0' && r.mask === '0.0.0.0'; });
      info[id] = {
        id: id, pid: proc.pid, rid: routerIdOf(lab, derived, id), ifaces: interfacesOf(lab, derived, id), routes: [], neighbors: [],
        originates: !!(proc.defaultOriginate && (proc.defaultOriginate.always || hasDefault))
      };
    });
    var ids = Object.keys(info);

    function ifaceOf(router, name) { return info[router] ? info[router].ifaces.filter(function (i) { return i.name === name; })[0] : null; }

    // Who hears whose hellos.
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.passive || a.loop || !info[id].rid) return;
        l2.endpointsFrom(lab, derived, { device: id, iface: a.name }).forEach(function (e) {
          var b = e.device !== id && !!info[e.device] && ifaceOf(e.device, e.iface);
          if (!b || b.passive || b.loop) return;
          if (a.area !== b.area || a.subnet !== b.subnet || a.subnetMask !== b.subnetMask) return;
          if (a.hello !== b.hello || a.dead !== b.dead || a.type !== b.type) return;
          if (info[e.device].rid === info[id].rid || !info[e.device].rid) return;
          a.peers.push(b);
        });
      });
    });

    // Segments: ports that hear each other share one election.
    var segments = [];
    var segmentOf = {};
    function key(i) { return i.router + '|' + i.name; }
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (segmentOf[key(a)] !== undefined) return;
        var members = [];
        var queue = [a];
        segmentOf[key(a)] = segments.length;
        while (queue.length) {
          var at = queue.shift();
          members.push(at);
          at.peers.forEach(function (p) {
            if (segmentOf[key(p)] === undefined) { segmentOf[key(p)] = segments.length; queue.push(p); }
          });
        }
        segments.push(members);
        members.forEach(function (m) { m.segment = segments.length - 1; });
      });
    });

    function byRank(x, y) { return (y.priority - x.priority) || (ip.parse(info[y.router].rid) - ip.parse(info[x.router].rid)); }
    segments.forEach(function (members) {
      var first = members[0];
      if (first.type === 'point-to-point') { members.forEach(function (m) { m.state = first.peers.length || m.peers.length ? 'P2P' : 'DOWN'; }); return; }
      if (first.loop) { members.forEach(function (m) { m.state = 'LOOP'; }); return; }
      var eligible = members.filter(function (m) { return m.priority > 0; }).sort(byRank);
      var dr = eligible[0] || null;
      var bdr = eligible[1] || null;
      members.forEach(function (m) {
        m.state = m === dr ? 'DR' : (m === bdr ? 'BDR' : 'DROTHER');
        m.dr = dr; m.bdr = bdr;
      });
    });

    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        a.peers.forEach(function (b) {
          var broadcast = a.type !== 'point-to-point';
          var full = !broadcast || a.state === 'DR' || a.state === 'BDR' || b.state === 'DR' || b.state === 'BDR';
          var n = {
            rid: info[b.router].rid, priority: b.priority, address: b.ip, iface: a.name, router: b.router,
            state: full ? 'FULL' : '2WAY', role: broadcast ? b.state : '-', area: a.area, hello: a.hello, dead: a.dead
          };
          a.neighbors.push(n);
          info[id].neighbors.push(n);
        });
      });
    });

    // Shortest-path first from every router.
    ids.forEach(function (source) { spf(info, ids, segments, source); });

    cache = { lab: lab, derived: derived, result: info };
    return info;
  }

  function spf(info, ids, segments, source) {
    // Edges: p2p links connect routers directly; a shared segment is a node that every member joins.
    var edges = {};
    function add(from, to, cost, via) { (edges[from] || (edges[from] = [])).push({ to: to, cost: cost, via: via }); }
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (!a.peers.length) return;
        if (a.type === 'point-to-point') a.peers.forEach(function (b) { add('r:' + id, 'r:' + b.router, a.cost, { local: a, remote: b }); });
        else {
          add('r:' + id, 's:' + a.segment, a.cost, { local: a });
          add('s:' + a.segment, 'r:' + id, 0, { remote: a });
        }
      });
    });

    var dist = {};
    var hops = {};
    var done = {};
    dist['r:' + source] = 0;
    hops['r:' + source] = [];
    function mergeHops(into, more) {
      more.forEach(function (h) {
        if (!into.some(function (x) { return x.iface === h.iface && x.via === h.via; })) into.push(h);
      });
    }
    for (;;) {
      var u = null;
      Object.keys(dist).forEach(function (n) { if (!done[n] && (u === null || dist[n] < dist[u])) u = n; });
      if (u === null) break;
      done[u] = true;
      (edges[u] || []).forEach(function (e) {
        var nd = dist[u] + e.cost;
        var next;
        if (u === 'r:' + source) {
          next = e.via.remote ? [{ iface: e.via.local.name, via: e.via.remote.ip }] : [{ iface: e.via.local.name, via: null }];
        } else if (u.indexOf('s:') === 0 && e.via.remote) {
          next = hops[u].map(function (h) { return h.via === null ? { iface: h.iface, via: e.via.remote.ip } : h; });
        } else next = hops[u];
        if (e.to === 'r:' + source) return;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; hops[e.to] = next.slice(); }
        else if (nd === dist[e.to]) mergeHops(hops[e.to], next);
      });
    }

    var me = info[source];
    var mine = {};
    me.ifaces.forEach(function (i) { mine[i.subnet + '/' + i.subnetMask] = true; });
    var best = {};
    function offer(network, mask, cost, nextHops, type) {
      var k = network + '/' + mask;
      if (mine[k] && type === 'O') return;
      var good = nextHops.filter(function (h) { return h.via !== null; });
      if (!good.length) return;
      if (!best[k] || cost < best[k].cost) best[k] = { network: network, mask: mask, cost: cost, hops: good.slice(), type: type };
      else if (cost === best[k].cost) mergeHops(best[k].hops, good);
    }
    ids.forEach(function (id) {
      if (id === source) return;
      info[id].ifaces.forEach(function (a) {
        var transit = a.peers.length > 0 && a.type !== 'point-to-point';
        if (transit) {
          var seg = 's:' + a.segment;
          if (dist[seg] !== undefined) offer(a.subnet, a.subnetMask, dist[seg], hops[seg], 'O');
        } else if (dist['r:' + id] !== undefined) offer(a.subnet, a.subnetMask, dist['r:' + id] + a.cost, hops['r:' + id], 'O');
      });
    });

    // The nearest router that originates a default route.
    var nearest = null;
    ids.forEach(function (id) {
      if (id === source || dist['r:' + id] === undefined) return;
      if (!info[id].originates) return;
      if (nearest === null || dist['r:' + id] < dist['r:' + nearest]) nearest = id;
    });
    ids.forEach(function (id) {
      if (id === source || dist['r:' + id] === undefined || !info[id].originates) return;
      if (dist['r:' + id] === dist['r:' + nearest]) offer('0.0.0.0', '0.0.0.0', 1, hops['r:' + id], 'E2');
    });

    me.routes = Object.keys(best).map(function (k) { return best[k]; });
  }

  return { compute: compute, AD: AD };
});
