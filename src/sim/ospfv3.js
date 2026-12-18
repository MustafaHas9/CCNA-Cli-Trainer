// src/sim/ospfv3.js — OSPFv3 (IPv6): which interfaces run it, who becomes neighbours over link-local addresses, DR/BDR,
// and the IPv6 routes SPF would install. Like sim/ospf.js it is computed from configuration and cabling alone. [P4-16]
CT.define('sim/ospfv3', ['sim/l2-domain', 'sim/ipv6-addr', 'model/config', 'util/ip', 'util/ipv6'], function (l2, addr6, modelConfig, ip, v6) {
  'use strict';

  var AD = 110;
  var cache = { lab: null, derived: null, result: null };

  function routing(device) { return !!(device.running.ipv6 && device.running.ipv6.unicastRouting); }

  // The interfaces that run OSPFv3 on one router, in profile order.
  function interfacesOf(lab, derived, id) {
    var device = lab.devices[id];
    var proc = device.running.ospfv3;
    var out = [];
    if (!proc) return out;
    l2.l3Ifaces6(lab, derived, id).forEach(function (e) {
      var o = device.running.interfaces[e.iface].ospf3;
      if (!o || o.area === null) return;
      var loop = modelConfig.isLoopback(e.iface);
      var parent = derived[id][modelConfig.parentOf(e.iface)];
      var speed = loop ? 8000 : (parent && parent.oper ? parent.oper.speed : 1000);
      var passive = proc.passiveDefault ? proc.nonPassive.indexOf(e.iface) === -1 : proc.passive.indexOf(e.iface) !== -1;
      var hello = o.hello === null ? 10 : o.hello;
      var globals = e.addrs.filter(function (a) { return a.kind === 'global'; });
      var ll = e.addrs.filter(function (a) { return a.kind === 'link-local'; })[0];
      var names = modelConfig.interfaceNames(device.profile, device.running);
      out.push({
        router: id, name: e.iface, ll: ll.addr, area: o.area, pid: o.pid, loop: loop, passive: passive && !loop,
        type: o.network || (loop ? 'loopback' : 'broadcast'), ifIndex: names.indexOf(e.iface) + 1,
        cost: o.cost === null ? Math.max(1, Math.floor(proc.refBw / speed)) : o.cost,
        priority: o.priority, hello: hello, dead: o.dead === null ? hello * 4 : o.dead,
        prefixes: globals.map(function (a) { return loop ? { prefix: a.addr, len: 128 } : { prefix: v6.network(a.addr, a.len), len: a.len }; }),
        peers: [], neighbors: [], state: 'DOWN', segment: null
      });
    });
    return out;
  }

  // Configured router ID, else the highest IPv4 loopback address, else the highest IPv4 address of an up interface.
  function routerIdOf(lab, derived, id) {
    var proc = lab.devices[id].running.ospfv3;
    if (proc.routerId) return proc.routerId;
    var best = null;
    function higher(address, soFar) { return soFar === null || ip.parse(address) > ip.parse(soFar) ? address : soFar; }
    var up = l2.l3Ifaces(lab, derived, id);
    up.filter(function (e) { return modelConfig.isLoopback(e.iface); }).forEach(function (e) { best = higher(e.ip, best); });
    if (best !== null) return best;
    up.forEach(function (e) { best = higher(e.ip, best); });
    return best;
  }

  function key(i) { return i.router + '|' + i.name; }

  function compute(lab, derived) {
    if (cache.lab === lab && cache.derived === derived) return cache.result;
    var info = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!(device.profile.kind === 'router' || device.profile.l3) || !device.running.ospfv3 || !routing(device)) return;
      var proc = device.running.ospfv3;
      var hasDefault = ((device.running.ipv6 && device.running.ipv6.routes) || []).some(function (r) { return r.len === 0; });
      info[id] = {
        id: id, pid: proc.pid, rid: routerIdOf(lab, derived, id), ifaces: interfacesOf(lab, derived, id), routes: [], neighbors: [],
        originates: !!(proc.defaultOriginate && (proc.defaultOriginate.always || hasDefault))
      };
    });
    var ids = Object.keys(info);

    function ifaceOf(router, name) { return info[router] ? info[router].ifaces.filter(function (i) { return i.name === name; })[0] : null; }

    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.passive || a.loop || !info[id].rid) return;
        l2.endpointsFrom(lab, derived, { device: id, iface: a.name }, 6).forEach(function (e) {
          var b = e.device !== id && !!info[e.device] && ifaceOf(e.device, e.iface);
          if (!b || b.passive || b.loop) return;
          if (a.area !== b.area || a.hello !== b.hello || a.dead !== b.dead || a.type !== b.type) return;
          if (info[e.device].rid === info[id].rid || !info[e.device].rid) return;
          a.peers.push(b);
        });
      });
    });

    var segments = [];
    var segmentOf = {};
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (segmentOf[key(a)] !== undefined) return;
        var members = [];
        var queue = [a];
        segmentOf[key(a)] = segments.length;
        while (queue.length) {
          var at = queue.shift();
          members.push(at);
          at.peers.forEach(function (p) { if (segmentOf[key(p)] === undefined) { segmentOf[key(p)] = segments.length; queue.push(p); } });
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
      members.forEach(function (m) { m.state = m === dr ? 'DR' : (m === bdr ? 'BDR' : 'DROTHER'); m.dr = dr; m.bdr = bdr; });
    });

    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        a.peers.forEach(function (b) {
          var broadcast = a.type !== 'point-to-point';
          var full = !broadcast || a.state === 'DR' || a.state === 'BDR' || b.state === 'DR' || b.state === 'BDR';
          var n = {
            rid: info[b.router].rid, priority: b.priority, address: b.ll, ifIndex: b.ifIndex, iface: a.name, router: b.router,
            state: full ? 'FULL' : '2WAY', role: broadcast ? b.state : '-', area: a.area, hello: a.hello, dead: a.dead
          };
          a.neighbors.push(n);
          info[id].neighbors.push(n);
        });
      });
    });

    routeAll(info, ids);
    cache = { lab: lab, derived: derived, result: info };
    return info;
  }

  // ---- Areas: per-area SPF, then inter-area routes through the ABRs (same approach as sim/ospf.js, without ranges and stub areas) ----

  function areasOf(entry) {
    var a = [];
    entry.ifaces.forEach(function (i) { if (a.indexOf(i.area) === -1) a.push(i.area); });
    return a;
  }

  function mergeHops(into, more) {
    more.forEach(function (h) { if (!into.some(function (x) { return x.iface === h.iface && x.via === h.via; })) into.push(h); });
  }

  function pkey(prefix, len) { return v6.format(prefix) + '/' + len; }

  // Dijkstra over one area's routers and segments. -> { dist, hops } keyed 'r:<id>' / 's:<segment>'.
  function areaSpf(info, ids, area, source) {
    var edges = {};
    function add(from, to, cost, via) { (edges[from] || (edges[from] = [])).push({ to: to, cost: cost, via: via }); }
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.area !== area || !a.peers.length) return;
        if (a.type === 'point-to-point') a.peers.forEach(function (b) { add('r:' + id, 'r:' + b.router, a.cost, { local: a, remote: b }); });
        else { add('r:' + id, 's:' + a.segment, a.cost, { local: a }); add('s:' + a.segment, 'r:' + id, 0, { remote: a }); }
      });
    });
    var dist = {};
    var hops = {};
    var done = {};
    dist['r:' + source] = 0;
    hops['r:' + source] = [];
    for (;;) {
      var u = null;
      Object.keys(dist).forEach(function (n) { if (!done[n] && (u === null || dist[n] < dist[u])) u = n; });
      if (u === null) break;
      done[u] = true;
      (edges[u] || []).forEach(function (e) {
        var nd = dist[u] + e.cost;
        var next;
        if (u === 'r:' + source) next = e.via.remote ? [{ iface: e.via.local.name, via: e.via.remote.ll }] : [{ iface: e.via.local.name, via: null }];
        else if (u.indexOf('s:') === 0 && e.via.remote) next = hops[u].map(function (h) { return h.via === null ? { iface: h.iface, via: e.via.remote.ll } : h; });
        else next = hops[u];
        if (e.to === 'r:' + source) return;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; hops[e.to] = next.slice(); }
        else if (nd === dist[e.to]) mergeHops(hops[e.to], next);
      });
    }
    return { dist: dist, hops: hops };
  }

  function routeAll(info, ids) {
    var S = {};
    ids.forEach(function (id) { S[id] = {}; areasOf(info[id]).forEach(function (a) { S[id][a] = areaSpf(info, ids, a, id); }); });
    var abrs = ids.filter(function (id) { var a = areasOf(info[id]); return a.indexOf(0) !== -1 && a.length > 1; });
    abrs.forEach(function (id) { info[id].abr = true; });

    // What a router knows from its own areas: intra-area prefixes and ASBR locations.
    function intra(id) {
      var mine = {};
      info[id].ifaces.forEach(function (i) { i.prefixes.forEach(function (p) { mine[pkey(p.prefix, p.len)] = true; }); });
      var found = {};
      function offer(key, entry) {
        if (found[key] && found[key].cost < entry.cost) return;
        if (found[key] && found[key].cost === entry.cost) { mergeHops(found[key].hops, entry.hops); return; }
        found[key] = entry;
      }
      // Its own networks are never installed, but an ABR still advertises them into its other areas.
      info[id].ifaces.forEach(function (i) {
        i.prefixes.forEach(function (p) { offer(pkey(p.prefix, p.len), { key: pkey(p.prefix, p.len), kind: 'prefix', prefix: p.prefix, len: p.len, cost: i.cost, hops: [], area: i.area, intra: true, own: true }); });
      });
      areasOf(info[id]).forEach(function (area) {
        var spf = S[id][area];
        ids.forEach(function (o) {
          if (o === id) return;
          info[o].ifaces.forEach(function (a) {
            if (a.area !== area) return;
            var transit = a.peers.length > 0 && a.type !== 'point-to-point';
            var cost = null;
            var hops = null;
            if (transit) { if (spf.dist['s:' + a.segment] !== undefined) { cost = spf.dist['s:' + a.segment]; hops = spf.hops['s:' + a.segment]; } }
            else if (spf.dist['r:' + o] !== undefined) { cost = spf.dist['r:' + o] + a.cost; hops = spf.hops['r:' + o]; }
            if (cost === null) return;
            var good = hops.filter(function (h) { return h.via !== null; });
            if (!good.length) return;
            a.prefixes.forEach(function (p) {
              var k = pkey(p.prefix, p.len);
              if (!mine[k]) offer(k, { key: k, kind: 'prefix', prefix: p.prefix, len: p.len, cost: cost, hops: good.slice(), area: area, intra: true });
            });
          });
          if (info[o].originates && spf.dist['r:' + o] !== undefined) {
            var good2 = spf.hops['r:' + o].filter(function (h) { return h.via !== null; });
            if (good2.length) offer('asbr:' + o, { key: 'asbr:' + o, kind: 'asbr', router: o, cost: spf.dist['r:' + o], hops: good2.slice(), area: area, intra: true });
          }
        });
      });
      return found;
    }
    var own = {};
    ids.forEach(function (id) { own[id] = intra(id); });

    // Summaries each ABR floods: into the backbone (S0) and into every other area (SA).
    var S0 = {};
    var SA = {};
    abrs.forEach(function (b) { S0[b] = {}; SA[b] = {}; });
    function table(b) {
      var t = {};
      Object.keys(own[b]).forEach(function (k) { t[k] = own[b][k]; });
      abrs.forEach(function (c) {
        if (c === b || !S[b][0] || S[b][0].dist['r:' + c] === undefined) return;
        var base = S[b][0].dist['r:' + c];
        var hops = S[b][0].hops['r:' + c].filter(function (h) { return h.via !== null; });
        if (!hops.length) return;
        Object.keys(S0[c]).forEach(function (k) {
          var m = S0[c][k];
          if (t[k] && t[k].intra) return;
          var cost = base + m.cost;
          if (!t[k] || cost < t[k].cost) t[k] = { key: k, kind: m.kind, prefix: m.prefix, len: m.len, router: m.router, cost: cost, hops: hops.slice(), area: 0, intra: false };
          else if (cost === t[k].cost && !t[k].intra) mergeHops(t[k].hops, hops);
        });
      });
      return t;
    }
    var changed = true;
    var T = {};
    for (var round = 0; changed && round < 12; round++) {
      changed = false;
      abrs.forEach(function (b) {
        T[b] = table(b);
        var list = Object.keys(T[b]).map(function (k) { return T[b][k]; });
        var next0 = {};
        list.filter(function (e) { return e.intra && e.area !== 0; }).forEach(function (e) { next0[e.key] = { kind: e.kind, prefix: e.prefix, len: e.len, router: e.router, cost: e.cost }; });
        var nextA = {};
        areasOf(info[b]).filter(function (a) { return a !== 0; }).forEach(function (a) {
          var out = {};
          list.filter(function (e) { return (e.intra && e.area !== a) || !e.intra; }).forEach(function (e) {
            if (out[e.key] === undefined || e.cost < out[e.key].cost) out[e.key] = { kind: e.kind, prefix: e.prefix, len: e.len, router: e.router, cost: e.cost };
          });
          nextA[a] = out;
        });
        if (JSON.stringify(next0) !== JSON.stringify(S0[b]) || JSON.stringify(nextA) !== JSON.stringify(SA[b])) changed = true;
        S0[b] = next0;
        SA[b] = nextA;
      });
    }

    ids.forEach(function (id) {
      var me = info[id];
      var isAbr = abrs.indexOf(id) !== -1;
      var best = {};
      Object.keys(own[id]).forEach(function (k) { best[k] = own[id][k]; });
      var mineKeys = {};
      me.ifaces.forEach(function (i) { i.prefixes.forEach(function (p) { mineKeys[pkey(p.prefix, p.len)] = true; }); });
      areasOf(me).forEach(function (area) {
        if (isAbr && area !== 0) return; // an ABR only trusts backbone summaries
        abrs.forEach(function (b) {
          if (b === id || !S[id][area] || S[id][area].dist['r:' + b] === undefined) return;
          if (areasOf(info[b]).indexOf(area) === -1) return;
          var hops = S[id][area].hops['r:' + b].filter(function (h) { return h.via !== null; });
          if (!hops.length) return;
          var set = area === 0 ? S0[b] : SA[b][area] || {};
          Object.keys(set).forEach(function (k) {
            var m = set[k];
            if (mineKeys[k] || (best[k] && best[k].intra)) return;
            var cost = S[id][area].dist['r:' + b] + m.cost;
            if (!best[k] || cost < best[k].cost) best[k] = { key: k, kind: m.kind, prefix: m.prefix, len: m.len, router: m.router, cost: cost, hops: hops.slice(), intra: false };
            else if (cost === best[k].cost && !best[k].intra) mergeHops(best[k].hops, hops);
          });
        });
      });
      var routes = [];
      Object.keys(best).forEach(function (k) {
        var e = best[k];
        if (e.kind === 'prefix' && !e.own) routes.push({ prefix: e.prefix, len: e.len, cost: e.cost, hops: e.hops, type: e.intra ? 'O' : 'OI' });
      });
      // External default: the nearest ASBR(s) that originate one.
      var nearest = null;
      Object.keys(best).forEach(function (k) { var e = best[k]; if (e.kind === 'asbr' && e.router !== id && (nearest === null || e.cost < nearest)) nearest = e.cost; });
      if (nearest !== null) {
        var hops = [];
        Object.keys(best).forEach(function (k) { var e = best[k]; if (e.kind === 'asbr' && e.router !== id && e.cost === nearest) mergeHops(hops, e.hops); });
        if (hops.length) routes.push({ prefix: [0, 0, 0, 0, 0, 0, 0, 0], len: 0, cost: 1, hops: hops, type: 'E2' });
      }
      me.routes = routes;
    });
  }
  return { compute: compute, AD: AD };
});