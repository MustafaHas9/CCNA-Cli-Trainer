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
    var up = {};
    l2.l3Ifaces(lab, derived, id).forEach(function (e) { up[e.iface] = true; });
    // Interfaces that are down still show in "show ip ospf interface" (state DOWN), so they are listed too, flagged `down`.
    modelConfig.interfaceNames(device.profile, device.running).map(function (name) {
      var cfg = device.running.interfaces[name];
      var def = modelConfig.typeDefForName(name, device.profile);
      if (!cfg.ip || (def.kind === 'l2' && cfg.switchport) || (modelConfig.isSubinterface(name) && !cfg.encapsulation)) return null;
      return { iface: name, ip: cfg.ip.address, mask: cfg.ip.mask, down: !up[name] };
    }).filter(Boolean).forEach(function (e) {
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
        stub: areaType(proc, area), router: id, name: e.iface, ip: e.ip, mask: e.mask, area: area, how: how, loop: loop,
        passive: passive && !loop, type: ospf.network || (loop ? 'loopback' : 'broadcast'),
        cost: ospf.cost === null ? Math.max(1, Math.floor(proc.refBw / speed)) : ospf.cost,
        priority: ospf.priority, hello: hello, dead: ospf.dead === null ? hello * 4 : ospf.dead,
        subnet: loop ? e.ip : ip.network(e.ip, e.mask), subnetMask: loop ? '255.255.255.255' : e.mask,
        peers: [], neighbors: [], state: 'DOWN', segment: null, down: e.down
      });
    });
    return out;
  }

  // 'stub', 'nssa' or false: the area flag carried in hellos (both ends must agree).
  function areaType(proc, area) {
    var cfg = proc.areas && proc.areas[area];
    return cfg && cfg.nssa ? 'nssa' : (cfg && cfg.stub ? 'stub' : false);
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
      if (!modelConfig.canRoute(device) || !device.running.ospf) return;
      var proc = device.running.ospf;
      var statics = device.running.ip.routes || [];
      var hasDefault = statics.some(function (r) { return r.network === '0.0.0.0' && r.mask === '0.0.0.0'; });
      info[id] = {
        id: id, pid: proc.pid, abr: false, rid: routerIdOf(lab, derived, id), shown: interfacesOf(lab, derived, id), routes: [], neighbors: [],
        originates: !!(proc.defaultOriginate && (proc.defaultOriginate.always || hasDefault))
      };
    });
    var ids = Object.keys(info);
    // `ifaces` is what takes part in OSPF (up/up only); `shown` adds the down ones for the show commands.
    ids.forEach(function (id) { info[id].ifaces = info[id].shown.filter(function (i) { return !i.down; }); });

    function ifaceOf(router, name) { return info[router] ? info[router].ifaces.filter(function (i) { return i.name === name; })[0] : null; }

    // Who hears whose hellos.
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.passive || a.loop || !info[id].rid) return;
        l2.endpointsFrom(lab, derived, { device: id, iface: a.name }).forEach(function (e) {
          var b = e.device !== id && !!info[e.device] && ifaceOf(e.device, e.iface);
          if (!b || b.passive || b.loop) return;
          if (a.area !== b.area || a.subnet !== b.subnet || a.subnetMask !== b.subnetMask) return;
          if (a.hello !== b.hello || a.dead !== b.dead || a.type !== b.type || a.stub !== b.stub) return;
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
    routeAll(lab, info, ids);

    cache = { lab: lab, derived: derived, result: info };
    return info;
  }

  // ---- Areas: per-area SPF, then inter-area routes through ABRs (distance-vector over the backbone) ----

  function areasOf(entry) {
    var a = [];
    entry.ifaces.forEach(function (i) { if (a.indexOf(i.area) === -1) a.push(i.area); });
    return a;
  }

  // Dijkstra over one area's routers and segments. -> { dist, hops } keyed 'r:<id>' / 's:<segment>'.
  function areaSpf(info, ids, area, source) {
    var edges = {};
    function add(from, to, cost, via) { (edges[from] || (edges[from] = [])).push({ to: to, cost: cost, via: via }); }
    ids.forEach(function (id) {
      info[id].ifaces.forEach(function (a) {
        if (a.area !== area || !a.peers.length) return;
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
      more.forEach(function (h) { if (!into.some(function (x) { return x.iface === h.iface && x.via === h.via; })) into.push(h); });
    }
    for (;;) {
      var u = null;
      Object.keys(dist).forEach(function (n) { if (!done[n] && (u === null || dist[n] < dist[u])) u = n; });
      if (u === null) break;
      done[u] = true;
      (edges[u] || []).forEach(function (e) {
        var nd = dist[u] + e.cost;
        var next;
        if (u === 'r:' + source) next = e.via.remote ? [{ iface: e.via.local.name, via: e.via.remote.ip }] : [{ iface: e.via.local.name, via: null }];
        else if (u.indexOf('s:') === 0 && e.via.remote) next = hops[u].map(function (h) { return h.via === null ? { iface: h.iface, via: e.via.remote.ip } : h; });
        else next = hops[u];
        if (e.to === 'r:' + source) return;
        if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; hops[e.to] = next.slice(); }
        else if (nd === dist[e.to]) mergeHops(hops[e.to], next);
      });
    }
    return { dist: dist, hops: hops };
  }

  function mergeInto(into, more) {
    more.forEach(function (h) { if (!into.some(function (x) { return x.iface === h.iface && x.via === h.via; })) into.push(h); });
  }

  function prefixKey(network, mask) { return network + '/' + mask; }

  function procAreas(lab, id) { return (lab.devices[id].running.ospf && lab.devices[id].running.ospf.areas) || {}; }

  // Replace the intra-area prefixes of `area` that fall inside a configured range by the range itself (cost = highest member).
  function summarize(entries, area, areaCfg) {
    var ranges = (areaCfg[area] && areaCfg[area].ranges) || [];
    if (!ranges.length) return entries;
    var out = entries.filter(function (e) { return e.kind !== 'prefix' || e.area !== area || !ranges.some(function (r) { return inRange(e, r); }); });
    ranges.forEach(function (r) {
      var members = entries.filter(function (e) { return e.kind === 'prefix' && e.area === area && e.intra && inRange(e, r); });
      if (!members.length || r.notAdvertise) return;
      var cost = r.cost !== null && r.cost !== undefined ? r.cost : Math.max.apply(null, members.map(function (m) { return m.cost; }));
      out.push({ key: prefixKey(r.network, r.mask), kind: 'prefix', network: r.network, mask: r.mask, cost: cost, area: area, intra: true });
    });
    return out;
  }
  function inRange(e, r) {
    var m = ip.parse(r.mask);
    return ((ip.parse(e.network) & m) >>> 0) === ((ip.parse(r.network) & m) >>> 0) && ip.maskToPrefix(e.mask) >= ip.maskToPrefix(r.mask);
  }

  function routeAll(lab, info, ids) {
    var S = {};
    ids.forEach(function (id) { S[id] = {}; areasOf(info[id]).forEach(function (a) { S[id][a] = areaSpf(info, ids, a, id); }); });
    var stub = {}; // areas without type 5 externals: stub and NSSA
    var realStub = {};
    var nssaOf = {};
    ids.forEach(function (id) {
      var cfg = procAreas(lab, id);
      Object.keys(cfg).forEach(function (a) {
        if (cfg[a].stub) { stub[a] = cfg[a].stub; realStub[a] = true; }
        if (cfg[a].nssa) { stub[a] = cfg[a].nssa; nssaOf[a] = true; }
      });
    });
    var abrs = ids.filter(function (id) { var a = areasOf(info[id]); return a.indexOf(0) !== -1 && a.length > 1; });
    abrs.forEach(function (id) { info[id].abr = true; });

    // What a router knows from its own areas: intra-area prefixes and ASBR locations.
    function intra(id) {
      var mine = {};
      info[id].ifaces.forEach(function (i) { mine[prefixKey(i.subnet, i.subnetMask)] = true; });
      var found = {};
      function offer(key, entry) {
        if (found[key] && (found[key].cost < entry.cost)) return;
        if (found[key] && found[key].cost === entry.cost) { mergeInto(found[key].hops, entry.hops); return; }
        found[key] = entry;
      }
      // The router's own networks are part of what it advertises (an ABR summarises them into its other areas); they are never installed.
      info[id].ifaces.forEach(function (i) {
        offer(prefixKey(i.subnet, i.subnetMask), { key: prefixKey(i.subnet, i.subnetMask), kind: 'prefix', network: i.subnet, mask: i.subnetMask, cost: i.cost, hops: [], area: i.area, intra: true, own: true });
      });
      areasOf(info[id]).forEach(function (area) {
        var spf = S[id][area];
        ids.forEach(function (o) {
          if (o === id) return;
          info[o].ifaces.forEach(function (a) {
            if (a.area !== area) return;
            var transit = a.peers.length > 0 && a.type !== 'point-to-point';
            var k = prefixKey(a.subnet, a.subnetMask);
            if (mine[k]) return;
            var cost = null;
            var hops = null;
            if (transit) { if (spf.dist['s:' + a.segment] !== undefined) { cost = spf.dist['s:' + a.segment]; hops = spf.hops['s:' + a.segment]; } }
            else if (spf.dist['r:' + o] !== undefined) { cost = spf.dist['r:' + o] + a.cost; hops = spf.hops['r:' + o]; }
            if (cost === null) return;
            var good = hops.filter(function (h) { return h.via !== null; });
            if (good.length) offer(k, { key: k, kind: 'prefix', network: a.subnet, mask: a.subnetMask, cost: cost, hops: good.slice(), area: area, intra: true });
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
          if (!t[k] || cost < t[k].cost) t[k] = { key: k, kind: m.kind, network: m.network, mask: m.mask, router: m.router, cost: cost, hops: hops.slice(), area: 0, intra: false };
          else if (cost === t[k].cost && !t[k].intra) mergeInto(t[k].hops, hops);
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
        var cfg = procAreas(lab, b);
        var list = Object.keys(T[b]).map(function (k) { return T[b][k]; });
        // ranges apply to the area the prefixes come from
        var zero = [];
        areasOf(info[b]).filter(function (a) { return a !== 0; }).forEach(function (a) {
          zero = zero.concat(summarize(list.filter(function (e) { return e.intra && e.area === a; }), a, cfg));
        });
        var next0 = {};
        zero.forEach(function (e) { next0[e.key] = { kind: e.kind, network: e.network, mask: e.mask, router: e.router, cost: e.cost }; });
        var nextA = {};
        areasOf(info[b]).filter(function (a) { return a !== 0; }).forEach(function (a) {
          var out = {};
          if (cfg[a] && (cfg[a].stub === 'no-summary' || cfg[a].nssa === 'no-summary')) { out['0.0.0.0/0.0.0.0'] = { kind: 'prefix', network: '0.0.0.0', mask: '0.0.0.0', cost: 1 }; nextA[a] = out; return; }
          var src = [];
          areasOf(info[b]).filter(function (x) { return x !== a; }).forEach(function (x) { src = src.concat(summarize(list.filter(function (e) { return e.intra && e.area === x; }), x, cfg)); });
          src = src.concat(list.filter(function (e) { return !e.intra; }));
          src.forEach(function (e) {
            if (stub[a] && e.kind === 'asbr') return;
            if (out[e.key] === undefined || e.cost < out[e.key].cost) out[e.key] = { kind: e.kind, network: e.network, mask: e.mask, router: e.router, cost: e.cost };
          });
          if (realStub[a]) out['0.0.0.0/0.0.0.0'] = { kind: 'prefix', network: '0.0.0.0', mask: '0.0.0.0', cost: 1 };
          else if (nssaOf[a] && cfg[a] && cfg[a].nssaDefault) out['0.0.0.0/0.0.0.0'] = { kind: 'prefix', network: '0.0.0.0', mask: '0.0.0.0', cost: 1, ntype: 'N2' };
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
      me.ifaces.forEach(function (i) { mineKeys[prefixKey(i.subnet, i.subnetMask)] = true; });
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
            if (!best[k] || cost < best[k].cost) best[k] = { key: k, kind: m.kind, network: m.network, mask: m.mask, router: m.router, cost: m.ntype ? m.cost : cost, hops: hops.slice(), intra: false, ntype: m.ntype };
            else if (cost === best[k].cost && !best[k].intra) mergeInto(best[k].hops, hops);
          });
        });
      });
      var routes = [];
      Object.keys(best).forEach(function (k) {
        var e = best[k];
        if (e.kind === 'prefix' && !e.own) routes.push({ network: e.network, mask: e.mask, cost: e.cost, hops: e.hops, type: e.ntype || (e.intra ? 'O' : 'IA') });
      });
      // External default: nearest ASBR, unless every area of this router is a stub.
      // An ASBR inside an NSSA floods its default as type 7: the area's routers see N2, other areas see it translated by the ABR (E2).
      function inNssa(e) { return e.intra && nssaOf[e.area]; }
      function nearest(pick) {
        var best0 = null;
        var hopsOut = [];
        Object.keys(best).forEach(function (k) { var e = best[k]; if (e.kind === 'asbr' && e.router !== id && pick(e) && (best0 === null || e.cost < best0)) best0 = e.cost; });
        if (best0 !== null) Object.keys(best).forEach(function (k) { var e = best[k]; if (e.kind === 'asbr' && e.router !== id && pick(e) && e.cost === best0) mergeInto(hopsOut, e.hops); });
        return best0 === null ? null : hopsOut;
      }
      var external = areasOf(me).some(function (a) { return !stub[a]; });
      var e2hops = external ? nearest(function (e) { return !inNssa(e); }) : null;
      if (e2hops) routes.push({ network: '0.0.0.0', mask: '0.0.0.0', cost: 1, hops: e2hops, type: 'E2' });
      var n2hops = e2hops || routes.some(function (r) { return r.mask === '0.0.0.0'; }) ? null : nearest(inNssa);
      if (n2hops) routes.push({ network: '0.0.0.0', mask: '0.0.0.0', cost: 1, hops: n2hops, type: 'N2' });
      me.routes = routes;
      me.nssaAreas = areasOf(me).filter(function (a) { return nssaOf[a]; });
      me.stubAreas = areasOf(me).filter(function (a) { return stub[a]; });
      me.borders = [];
      Object.keys(best).forEach(function (k) {
        var e = best[k];
        if (e.kind === 'asbr') me.borders.push({ router: e.router, kind: 'ASBR', cost: e.cost, hops: e.hops, intra: e.intra, area: e.area });
      });
      abrs.forEach(function (b) {
        if (b === id) return;
        var shared = areasOf(me).filter(function (a) { return areasOf(info[b]).indexOf(a) !== -1 && S[id][a] && S[id][a].dist['r:' + b] !== undefined; })[0];
        if (shared === undefined) return;
        me.borders.push({ router: b, kind: 'ABR', cost: S[id][shared].dist['r:' + b], hops: S[id][shared].hops['r:' + b].filter(function (h) { return h.via !== null; }), intra: true, area: shared });
      });
    });
  }
  return { compute: compute, AD: AD };
});
