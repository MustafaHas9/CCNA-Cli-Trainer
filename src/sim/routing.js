// src/sim/routing.js — a router's routing table (connected, local, static) and longest-prefix lookup. [P4-01]
CT.define('sim/routing', ['sim/l2-domain', 'sim/ospf', 'sim/eigrp', 'sim/bgp', 'util/ip'], function (l2, ospf, eigrp, bgp, ip) {
  'use strict';

  function prefixLen(mask) { return ip.maskToPrefix(mask); }

  function covers(route, address) { return ip.network(address, route.mask) === route.network; }

  // Every route with the longest matching prefix (more than one means equal-cost paths).
  function lookup(routes, address) {
    var best = [];
    var bestLen = -1;
    routes.forEach(function (r) {
      if (!covers(r, address)) return;
      var len = prefixLen(r.mask);
      if (len > bestLen) { best = [r]; bestLen = len; }
      else if (len === bestLen) best.push(r);
    });
    return best;
  }

  // -> [{ code: 'C'|'L'|'S'|'O', network, mask, iface, nextHop, ad }] sorted by network then prefix length.
  // A static route is installed only while its exit interface is up, or its next hop is covered by another
  // installed route (a connected one, or a static that itself resolved: recursive lookup). The default route is
  // never used to resolve a next hop. Among statics for one prefix the lowest administrative distance wins.
  function baseTable(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    var routes = [];
    var upIfaces = {};
    l2.l3Ifaces(lab, derived, deviceId).forEach(function (e) {
      routes.push({ code: 'C', network: ip.network(e.ip, e.mask), mask: e.mask, iface: e.iface, nextHop: null, ad: 0 });
      // A /32 interface address is its own connected route; IOS then installs no separate local route.
      if (e.mask !== '255.255.255.255') routes.push({ code: 'L', network: e.ip, mask: '255.255.255.255', iface: e.iface, nextHop: null, ad: 0 });
    });
    Object.keys(derived[deviceId]).forEach(function (name) {
      var st = derived[deviceId][name];
      if (st.status === 'up' && st.protocol === 'up') upIfaces[name] = true;
    });

    var connected = {};
    routes.forEach(function (r) { connected[r.network + '/' + r.mask] = true; });
    var pending = (device.running.ip.routes || []).filter(function (s) { return !connected[s.network + '/' + s.mask]; });
    // A DHCP server's default-router becomes a default route with distance 254.
    var leases = device.runtime.dhcpLease || {};
    Object.keys(leases).forEach(function (name) {
      var cfg = device.running.interfaces[name];
      if (leases[name].router && cfg && cfg.ip && cfg.ip.method === 'DHCP' && upIfaces[name] && !connected['0.0.0.0/0.0.0.0']) {
        pending.push({ network: '0.0.0.0', mask: '0.0.0.0', nextHop: leases[name].router, iface: null, ad: 254 });
      }
    });

    var installed = {}; // "network/mask" -> the distance already installed for it
    var progress = true;
    while (progress) {
      progress = false;
      var ready = pending.filter(function (s) {
        if (s.iface) return !!upIfaces[s.iface];
        return lookup(routes, s.nextHop).some(function (r) { return r.mask !== '0.0.0.0'; });
      });
      // Lowest distance first, so a floating static never displaces a better one found in the same pass.
      ready.sort(function (a, b) { return a.ad - b.ad; });
      ready.forEach(function (s) {
        var key = s.network + '/' + s.mask;
        pending.splice(pending.indexOf(s), 1);
        progress = true;
        if (installed[key] !== undefined && installed[key] < s.ad) return;
        if (installed[key] !== undefined && installed[key] > s.ad) {
          routes = routes.filter(function (r) { return !(r.code === 'S' && r.network === s.network && r.mask === s.mask); });
        }
        installed[key] = s.ad;
        routes.push({ code: 'S', network: s.network, mask: s.mask, iface: s.iface || null, nextHop: s.nextHop || null, ad: s.ad });
      });
    }

    // EIGRP routes (distance 90) lose to connected and to statics with a lower distance, and replace floating statics.
    var dual = eigrp.compute(lab, derived)[deviceId];
    if (dual) {
      dual.routes.forEach(function (o) {
        var rivals = routes.filter(function (r) { return r.network === o.network && r.mask === o.mask; });
        if (rivals.some(function (r) { return r.code === 'C' || r.ad <= eigrp.AD; })) return;
        routes = routes.filter(function (r) { return rivals.indexOf(r) === -1; });
        o.hops.forEach(function (h) { routes.push({ code: 'D', network: o.network, mask: o.mask, iface: h.iface, nextHop: h.via, ad: eigrp.AD, metric: o.metric }); });
      });
    }

    // OSPF routes (distance 110) lose to connected and to statics with a lower distance, and replace floating statics.
    var learned = ospf.compute(lab, derived)[deviceId];
    if (learned) {
      learned.routes.forEach(function (o) {
        var rivals = routes.filter(function (r) { return r.network === o.network && r.mask === o.mask; });
        if (rivals.some(function (r) { return r.code === 'C' || r.ad <= ospf.AD; })) return;
        routes = routes.filter(function (r) { return rivals.indexOf(r) === -1; });
        o.hops.forEach(function (h) {
          routes.push({ code: 'O', ext: o.type === 'E2' || o.type === 'N2' ? o.type : null, ia: o.type === 'IA', network: o.network, mask: o.mask, iface: h.iface, nextHop: h.via, ad: ospf.AD, metric: o.cost });
        });
      });
    }

    return routes;
  }

  // Everything above plus BGP (distance 20 for eBGP, 200 for iBGP): the table packets are forwarded by.
  function table(lab, derived, deviceId) {
    var routes = baseTable(lab, derived, deviceId);
    var learned = (lab.devices[deviceId].running.bgp) ? bgp.compute(lab, derived, baseTable)[deviceId] : null;
    if (learned) {
      learned.routes.forEach(function (o) {
        var rivals = routes.filter(function (r) { return r.network === o.network && r.mask === o.mask; });
        if (rivals.some(function (r) { return r.code === 'C' || r.ad <= o.ad; })) return;
        routes = routes.filter(function (r) { return rivals.indexOf(r) === -1; });
        routes.push({ code: 'B', network: o.network, mask: o.mask, iface: null, nextHop: o.nextHop, ad: o.ad, metric: o.metric });
      });
    }
    return routes.sort(function (a, b) {
      return (ip.parse(a.network) - ip.parse(b.network)) || (prefixLen(a.mask) - prefixLen(b.mask));
    });
  }

  // The interface and neighbour address used to send toward `address`, following recursive next hops.
  // -> { iface, via } (via = the address to ARP for) or null when there is no route.
  function resolve(routes, address) {
    var target = address;
    for (var depth = 0; depth < 16; depth++) {
      var hit = lookup(routes, target)[0];
      if (!hit) return null;
      if (hit.iface) return { iface: hit.iface, via: hit.nextHop || target };
      target = hit.nextHop;
    }
    return null;
  }

  return { table: table, baseTable: baseTable, lookup: lookup, resolve: resolve };
});
