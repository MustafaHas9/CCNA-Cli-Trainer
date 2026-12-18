// src/sim/ipv6.js — IPv6 addresses (incl. SLAAC), the routing table, neighbour discovery and ping paths. [P4-15]
CT.define('sim/ipv6', ['sim/l2-domain', 'sim/ipv6-addr', 'sim/arp', 'sim/ospfv3', 'util/ipv6', 'model/config'], function (l2, addr6, arp, ospfv3, v6, modelConfig) {
  'use strict';

  var MAX_HOPS = 16;
  var ND_REACHABLE_MS = 30000;

  function up(derived, id, name) { var st = derived[id][name]; return !!st && st.status === 'up' && st.protocol === 'up'; }
  function ifacesWithIpv6(lab, id) {
    var device = lab.devices[id];
    return modelConfig.interfaceNames(device.profile, device.running).filter(function (n) { return addr6.active(device.running.interfaces[n]); });
  }
  function routing(lab, id) { var r = lab.devices[id].running.ipv6; return !!(r && r.unicastRouting); }

  // Addresses learned by stateless autoconfiguration from routers advertising a /64 on the same link.
  // -> [{ addr, len, kind: 'global', eui: true, auto: true, router: { device, iface, ll } }]
  function slaac(lab, derived, id, name) {
    var device = lab.devices[id];
    var cfg = device.running.interfaces[name];
    if (!cfg.ipv6 || !cfg.ipv6.autoconfig || !up(derived, id, name)) return [];
    var mine = addr6.staticAddrs(device, name);
    if (!mine.length) return [];
    var out = [];
    l2.endpointsFrom(lab, derived, { device: id, iface: name }, 6).forEach(function (e) {
      if (!routing(lab, e.device)) return;
      e.addrs.forEach(function (a) {
        if (a.kind !== 'global' || a.len !== 64) return;
        out.push({ addr: v6.withIdentifier(v6.network(a.addr, 64), v6.eui64(addr6.macOf(device, name))), len: 64, kind: 'global', eui: true, auto: true, router: { device: e.device, iface: e.iface, ll: e.addrs[0].addr } });
      });
    });
    return out;
  }

  function addressesOf(lab, derived, id, name) {
    return addr6.staticAddrs(lab.devices[id], name).concat(slaac(lab, derived, id, name));
  }

  function owns(lab, derived, id, target) {
    return ifacesWithIpv6(lab, id).some(function (n) { return up(derived, id, n) && addressesOf(lab, derived, id, n).some(function (a) { return v6.equal(a.addr, target); }); });
  }

  // The IPv6 routing table: [{ code: 'C'|'L'|'S'|'ND', prefix (array), len, iface, via (array|null), ad, metric }], sorted by prefix.
  function table(lab, derived, id) {
    var device = lab.devices[id];
    var out = [];
    ifacesWithIpv6(lab, id).forEach(function (name) {
      if (!up(derived, id, name)) return;
      addressesOf(lab, derived, id, name).forEach(function (a) {
        if (a.kind !== 'global') return;
        if (a.len < 128) out.push({ code: 'C', prefix: v6.network(a.addr, a.len), len: a.len, iface: name, via: null, ad: 0, metric: 0 });
        out.push({ code: 'L', prefix: a.addr, len: 128, iface: name, via: null, ad: 0, metric: 0 });
      });
      var cfg = device.running.interfaces[name];
      var auto = slaac(lab, derived, id, name)[0];
      if (cfg.ipv6.autoconfig && cfg.ipv6.autoconfig.defaultRoute && auto) out.push({ code: 'ND', prefix: [0, 0, 0, 0, 0, 0, 0, 0], len: 0, iface: name, via: auto.router.ll, ad: 2, metric: 0 });
    });
    var connected = out.filter(function (r) { return r.code === 'C'; });
    ((device.running.ipv6 && device.running.ipv6.routes) || []).forEach(function (r) {
      var prefix = v6.parse(r.prefix);
      var next = r.next ? v6.parse(r.next) : null;
      var iface = r.iface;
      if (iface && !(derived[id][iface] && up(derived, id, iface))) return;
      if (next && !iface) {
        var on = connected.filter(function (c) { return v6.sameNetwork(c.prefix, next, c.len); })[0];
        if (!on) return; // the next hop is not on a connected network
        iface = on.iface;
      }
      out.push({ code: 'S', prefix: prefix, len: r.len, iface: iface, via: next, ad: r.ad || 1, metric: 0, explicitIface: !!r.iface });
    });
    // OSPFv3 routes (distance 110) lose to connected and to statics with a lower or equal distance.
    var learned = ospfv3.compute(lab, derived)[id];
    ((learned && learned.routes) || []).forEach(function (o) {
      var rivals = out.filter(function (r) { return r.len === o.len && v6.equal(r.prefix, o.prefix) && r.code !== 'L'; });
      if (rivals.some(function (r) { return r.code === 'C' || r.ad <= ospfv3.AD; })) return;
      o.hops.forEach(function (h) { out.push({ code: 'O', ia: o.type === 'OI', ext: o.type === 'E2' ? 'E2' : null, prefix: o.prefix, len: o.len, iface: h.iface, via: h.via, ad: ospfv3.AD, metric: o.cost, explicitIface: true }); });
    });
    out.sort(function (a, b) {
      for (var i = 0; i < 8; i++) if (a.prefix[i] !== b.prefix[i]) return a.prefix[i] - b.prefix[i];
      return a.len - b.len;
    });
    return out;
  }

  // Where a packet for `target` leaves: { iface, next (array) } or null. Connected networks first (longest prefix), then routes.
  function egress(lab, derived, id, target) {
    var best = null;
    table(lab, derived, id).forEach(function (r) {
      if (r.code === 'L' || !v6.sameNetwork(r.prefix, target, r.len)) return;
      if (!best || r.len > best.len || (r.len === best.len && r.ad < best.ad)) best = r;
    });
    if (!best) return null;
    return { iface: best.iface, next: best.via || target };
  }

  function sourceAddress(lab, derived, id, iface, target) {
    var all = addressesOf(lab, derived, id, iface);
    var global = all.filter(function (a) { return a.kind === 'global'; })[0];
    var ll = all.filter(function (a) { return a.kind === 'link-local'; })[0];
    return (global || ll).addr;
  }

  function findOwner(lab, derived, domain, next) {
    for (var i = 0; i < domain.length; i++) {
      var all = addressesOf(lab, derived, domain[i].device, domain[i].iface);
      if (all.some(function (a) { return v6.equal(a.addr, next); })) return domain[i];
    }
    return null;
  }

  // Follow a packet from `id` to the device that owns `target`.
  // -> { ok, hops: [{ from: { device, iface, addr }, to: { device, iface }, next }], noRouteAt, source }
  function walk(lab, derived, id, target, srcOverride) {
    var result = { ok: false, hops: [], noRouteAt: null, source: srcOverride || null };
    var current = id;
    if (owns(lab, derived, id, target)) { result.ok = true; return result; }
    for (var n = 0; n < MAX_HOPS; n++) {
      if (n > 0 && !routing(lab, current)) return result; // hosts and routers without ipv6 unicast-routing do not forward
      var out = egress(lab, derived, current, target);
      if (!out) { if (n > 0) result.noRouteAt = current; return result; }
      var domain = l2.endpointsFrom(lab, derived, { device: current, iface: out.iface }, 6);
      var owner = findOwner(lab, derived, domain, out.next);
      var from = sourceAddress(lab, derived, current, out.iface, target);
      if (n === 0 && !result.source) result.source = from;
      if (!owner) return result;
      result.hops.push({ from: { device: current, iface: out.iface, addr: from }, to: { device: owner.device, iface: owner.iface }, next: out.next });
      current = owner.device;
      if (owns(lab, derived, current, target)) { result.ok = true; return result; }
    }
    return result;
  }

  function ndKey(addr) { return v6.format(addr); }
  function cacheOf(device) { return device.runtime.nd || (device.runtime.nd = []); }
  function cached(device, addr) { var k = ndKey(addr); return cacheOf(device).some(function (e) { return e.addr === k; }); }

  // -> { reachable, unreachable, ndNeeded, hops, source }
  function plan(lab, derived, sourceId, target, opts) {
    var result = { reachable: false, unreachable: false, ndNeeded: false, hops: [], source: null, target: target };
    if (owns(lab, derived, sourceId, target)) { result.reachable = true; return result; }
    var there = walk(lab, derived, sourceId, target, null);
    result.source = there.source;
    result.hops = there.hops;
    if (there.hops.length) result.ndNeeded = !cached(lab.devices[sourceId], there.hops[0].next);
    if (!there.ok && !there.noRouteAt) return result;
    var last = there.hops[there.hops.length - 1];
    var replier = there.ok ? last.to.device : there.noRouteAt;
    var back = there.source ? walk(lab, derived, replier, there.source, null) : { ok: false };
    if (!back.ok) return result;
    if (!there.ok) { result.unreachable = true; return result; }
    result.reachable = true;
    return result;
  }

  // Remember the neighbours a successful ping resolved, on both ends of every hop.
  function commit(lab, derived, p, now) {
    function learn(deviceId, addr, peerDevice, peerIface, localIface) {
      var dev = lab.devices[deviceId];
      var key = ndKey(addr);
      var list = cacheOf(dev);
      var mac = addr6.macOf(lab.devices[peerDevice], peerIface);
      for (var i = 0; i < list.length; i++) if (list[i].addr === key) { list[i].at = now; list[i].mac = mac; list[i].iface = localIface; return; }
      list.push({ addr: key, mac: mac, iface: localIface, at: now });
    }
    p.hops.forEach(function (h) {
      learn(h.from.device, h.next, h.to.device, h.to.iface, h.from.iface);
      learn(h.to.device, h.from.addr, h.from.device, h.from.iface, h.to.iface);
    });
  }

  // [{ addr, age (minutes), mac, state, iface }]
  function neighbors(device, now) {
    return cacheOf(device).map(function (e) {
      var ageMs = Math.max(0, now - e.at);
      return { addr: e.addr, age: Math.floor(ageMs / 60000), mac: e.mac, state: ageMs < ND_REACHABLE_MS ? 'REACH' : 'STALE', iface: e.iface };
    });
  }

  return { addressesOf: addressesOf, table: table, plan: plan, commit: commit, neighbors: neighbors, owns: owns, routing: routing, slaac: slaac };
});
