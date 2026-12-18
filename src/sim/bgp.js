// src/sim/bgp.js - BGP-4 (IPv4 unicast): which neighbours reach Established, and the best paths each router would install.
// eBGP needs a directly connected peer (or ebgp-multihop on both sides), iBGP needs a route to the peer's address. Paths follow the
// usual rules: AS-path loop check, iBGP split horizon, next-hop-self and an inaccessible next hop; best path = local origin, shortest
// AS path, eBGP over iBGP, lowest router ID. Computed from configuration and cabling alone. [P4-34]
CT.define('sim/bgp', ['sim/l2-domain', 'model/config', 'util/ip'], function (l2, modelConfig, ip) {
  'use strict';

  var AD_EBGP = 20;
  var AD_IBGP = 200;
  var cache = { lab: null, derived: null, result: null };

  function lookup(routes, address) {
    var best = null;
    var bestLen = -1;
    routes.forEach(function (r) {
      if (ip.network(address, r.mask) !== r.network) return;
      var len = ip.maskToPrefix(r.mask);
      if (len > bestLen) { best = r; bestLen = len; }
    });
    return best;
  }

  // The interface a packet to `address` leaves by (following recursive next hops).
  function egress(routes, address) {
    var target = address;
    for (var depth = 0; depth < 8; depth++) {
      var hit = lookup(routes, target);
      if (!hit) return null;
      if (hit.iface) return hit.iface;
      target = hit.nextHop;
    }
    return null;
  }

  function routerIdOf(lab, derived, id) {
    var proc = lab.devices[id].running.bgp;
    if (proc.routerId) return proc.routerId;
    var best = null;
    function higher(address, soFar) { return soFar === null || ip.parse(address) > ip.parse(soFar) ? address : soFar; }
    var up = l2.l3Ifaces(lab, derived, id);
    up.filter(function (e) { return modelConfig.isLoopback(e.iface); }).forEach(function (e) { best = higher(e.ip, best); });
    if (best !== null) return best;
    up.forEach(function (e) { best = higher(e.ip, best); });
    return best;
  }

  function sameAddr(lab, derived, id, address) {
    return l2.l3Ifaces(lab, derived, id).some(function (e) { return e.ip === address; });
  }

  function compute(lab, derived, baseTable) {
    if (cache.lab === lab && cache.derived === derived) return cache.result;
    var info = {};
    var base = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!modelConfig.canRoute(device) || !device.running.bgp) return;
      base[id] = baseTable(lab, derived, id);
      info[id] = { id: id, as: device.running.bgp.as, rid: routerIdOf(lab, derived, id), neighbors: [], table: [], routes: [], originated: [] };
    });
    var ids = Object.keys(info);

    // The address a router uses as the source of the session towards `n`.
    function sourceOf(id, n) {
      var l3 = l2.l3Ifaces(lab, derived, id);
      if (n.updateSource) { var u = l3.filter(function (e) { return e.iface === n.updateSource; })[0]; return u ? u.ip : null; }
      var out = egress(base[id], n.ip);
      var e = out && l3.filter(function (x) { return x.iface === out; })[0];
      return e ? e.ip : null;
    }

    // Sessions.
    var sessions = []; // { a, b, aSrc, bSrc, ebgp }
    ids.forEach(function (id) {
      var proc = lab.devices[id].running.bgp;
      proc.neighbors.forEach(function (n) {
        var entry = { ip: n.ip, remoteAs: n.remoteAs, description: n.description, shutdown: !!n.shutdown, state: n.shutdown ? 'Idle (Admin)' : 'Active', peer: null, src: null, ebgp: n.remoteAs !== info[id].as, nextHopSelf: !!n.nextHopSelf, upFor: 0 };
        info[id].neighbors.push(entry);
        if (n.shutdown) return;
        var owner = ids.filter(function (o) { return o !== id && sameAddr(lab, derived, o, n.ip); })[0];
        if (!owner) return;
        var theirs = lab.devices[owner].running.bgp;
        var mySrc = sourceOf(id, n);
        if (!mySrc || theirs.as !== n.remoteAs) return;
        var back = theirs.neighbors.filter(function (m) { return m.ip === mySrc && m.remoteAs === info[id].as && !m.shutdown; })[0];
        if (!back) return;
        var theirSrc = sourceOf(owner, back);
        if (theirSrc !== n.ip) return;
        if (entry.ebgp) {
          var direct = false;
          var out = egress(base[id], n.ip);
          if (out && !n.updateSource) direct = l2.endpointsFrom(lab, derived, { device: id, iface: out }).some(function (e) { return e.device === owner && e.ip === n.ip; });
          var multihop = (n.multihop || 0) > 1 && (back.multihop || 0) > 1;
          if (!direct && !(multihop && lookup(base[id], n.ip) && lookup(base[owner], mySrc))) return;
        } else if (!lookup(base[id], n.ip) || !lookup(base[owner], mySrc)) return;
        entry.state = 'Established';
        entry.peer = owner;
        entry.src = mySrc;
        entry.remoteRid = info[owner].rid;
        if (id < owner) sessions.push({ a: id, b: owner, aSrc: mySrc, bSrc: theirSrc, ebgp: entry.ebgp });
      });
    });

    function peersOf(id) {
      var out = [];
      sessions.forEach(function (s) {
        if (s.a === id) out.push({ id: s.b, mySrc: s.aSrc, theirSrc: s.bSrc, ebgp: s.ebgp });
        else if (s.b === id) out.push({ id: s.a, mySrc: s.bSrc, theirSrc: s.aSrc, ebgp: s.ebgp });
      });
      return out;
    }
    function neighborCfg(id, address) { return lab.devices[id].running.bgp.neighbors.filter(function (n) { return n.ip === address; })[0]; }

    // Locally originated prefixes: a network statement whose exact route exists in the routing table.
    var local = {};
    ids.forEach(function (id) {
      local[id] = [];
      lab.devices[id].running.bgp.networks.forEach(function (n) {
        var present = base[id].some(function (r) { return r.network === n.network && r.mask === n.mask; });
        if (!present) return;
        local[id].push({ network: n.network, mask: n.mask, nextHop: '0.0.0.0', asPath: [], from: 'local', fromRid: info[id].rid, fromIp: '0.0.0.0', weight: 32768 });
        info[id].originated.push(n.network + '/' + n.mask);
      });
    });

    function better(x, y) {
      if (x.from === 'local' && y.from !== 'local') return true;
      if (y.from === 'local' && x.from !== 'local') return false;
      if (x.asPath.length !== y.asPath.length) return x.asPath.length < y.asPath.length;
      if ((x.from === 'ebgp') !== (y.from === 'ebgp')) return x.from === 'ebgp';
      if (x.fromRid !== y.fromRid) return ip.parse(x.fromRid) < ip.parse(y.fromRid);
      return ip.parse(x.fromIp) < ip.parse(y.fromIp);
    }

    // Received paths per router: key -> [path]; iterate until nothing changes.
    var received = {};
    ids.forEach(function (id) { received[id] = {}; });
    var best = {};
    var invalid = {}; // id -> paths whose next hop cannot be resolved
    function selectBest(id) {
      invalid[id] = [];
      var out = {};
      var byKey = {};
      local[id].forEach(function (p) { (byKey[p.network + '/' + p.mask] = byKey[p.network + '/' + p.mask] || []).push(p); });
      Object.keys(received[id]).forEach(function (k) { received[id][k].forEach(function (p) { (byKey[k] = byKey[k] || []).push(p); }); });
      Object.keys(byKey).forEach(function (k) {
        var usable = byKey[k].filter(function (p) { return p.from === 'local' || !!lookup(base[id], p.nextHop); });
        byKey[k].forEach(function (p) { if (usable.indexOf(p) === -1) invalid[id].push(p); });
        if (!usable.length) return;
        out[k] = usable.reduce(function (a, b) { return better(b, a) ? b : a; });
      });
      return out;
    }
    ids.forEach(function (id) { best[id] = selectBest(id); });
    for (var round = 0; round < 12; round++) {
      var next = {};
      ids.forEach(function (id) { next[id] = {}; });
      ids.forEach(function (id) {
        peersOf(id).forEach(function (peer) {
          var cfg = neighborCfg(id, peer.theirSrc);
          Object.keys(best[id]).forEach(function (k) {
            var p = best[id][k];
            if (p.from === 'ibgp' && !peer.ebgp) return; // iBGP split horizon
            if (p.fromIp === peer.theirSrc) return;
            var path = peer.ebgp ? [info[id].as].concat(p.asPath) : p.asPath.slice();
            if (peer.ebgp && path.indexOf(info[peer.id].as) !== -1) return; // AS-path loop
            var hop = peer.ebgp || p.from === 'local' || (cfg && cfg.nextHopSelf) ? peer.mySrc : p.nextHop;
            (next[peer.id][k] = next[peer.id][k] || []).push({ network: p.network, mask: p.mask, nextHop: hop, asPath: path, from: peer.ebgp ? 'ebgp' : 'ibgp', fromRid: info[id].rid, fromIp: peer.mySrc, weight: 0 });
          });
        });
      });
      var changed = JSON.stringify(next) !== JSON.stringify(received);
      received = next;
      var nb = {};
      ids.forEach(function (id) { nb[id] = selectBest(id); });
      var same = JSON.stringify(nb) === JSON.stringify(best);
      best = nb;
      if (!changed && same) break;
    }

    ids.forEach(function (id) {
      var me = info[id];
      var rows = [];
      var bestKeys = Object.keys(best[id]);
      var all = {};
      local[id].forEach(function (p) { (all[p.network + '/' + p.mask] = all[p.network + '/' + p.mask] || []).push(p); });
      Object.keys(received[id]).forEach(function (k) { received[id][k].forEach(function (p) { (all[k] = all[k] || []).push(p); }); });
      Object.keys(all).sort(function (x, y) { return ip.parse(x.split('/')[0]) - ip.parse(y.split('/')[0]); }).forEach(function (k) {
        all[k].forEach(function (p) {
          rows.push({ network: p.network, mask: p.mask, nextHop: p.nextHop, asPath: p.asPath, from: p.from, valid: invalid[id].indexOf(p) === -1, best: best[id][k] === p, weight: p.weight });
        });
      });
      me.table = rows;
      bestKeys.forEach(function (k) {
        var p = best[id][k];
        if (p.from === 'local') return;
        me.routes.push({ network: p.network, mask: p.mask, nextHop: p.nextHop, ad: p.from === 'ebgp' ? AD_EBGP : AD_IBGP, metric: 0, asPath: p.asPath });
      });
      me.neighbors.forEach(function (n) { n.prefixes = n.peer ? Object.keys(received[id]).reduce(function (c, k) { return c + received[id][k].filter(function (p) { return p.fromIp === n.ip; }).length; }, 0) : 0; });
    });

    cache = { lab: lab, derived: derived, result: info };
    return info;
  }

  return { compute: compute, AD_EBGP: AD_EBGP, AD_IBGP: AD_IBGP };
});