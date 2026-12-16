// src/sim/ping.js — decides whether a ping gets an answer, and what ARP/duplicate-address side effects it has (ARCH §9.5). [P2-08]
CT.define('sim/ping', ['sim/l2-domain', 'sim/arp', 'sim/routing'], function (l2, arp, routing) {
  'use strict';

  var MAX_HOPS = 30;

  function dupText(address, ifName, sourcedBy) {
    return '%IP-4-DUPADDR: Duplicate address ' + address + ' on ' + ifName + ', sourced by ' + sourcedBy;
  }

  function ownsIp(lab, derived, deviceId, address) {
    return l2.l3Ifaces(lab, derived, deviceId).some(function (e) { return e.ip === address; });
  }

  function isRouter(lab, deviceId) { return lab.devices[deviceId].profile.kind === 'router'; }

  // Where a device sends a packet for `target`: { iface (its own l3 entry), arpTarget } or null.
  // A router consults its routing table; a switch has only its connected subnets and default gateway.
  function egressFor(lab, derived, deviceId, target) {
    var ifaces = l2.l3Ifaces(lab, derived, deviceId);
    if (isRouter(lab, deviceId)) {
      var hop = routing.resolve(routing.table(lab, derived, deviceId), target);
      if (!hop) return null;
      var out = ifaces.filter(function (e) { return e.iface === hop.iface; })[0];
      return out ? { iface: out, arpTarget: hop.via } : null;
    }
    for (var i = 0; i < ifaces.length; i++) {
      if (l2.sameSubnet(ifaces[i].ip, target, ifaces[i].mask)) return { iface: ifaces[i], arpTarget: target };
    }
    var gw = lab.devices[deviceId].running.ip.defaultGateway;
    if (gw) {
      for (var j = 0; j < ifaces.length; j++) {
        if (l2.sameSubnet(ifaces[j].ip, gw, ifaces[j].mask)) return { iface: ifaces[j], arpTarget: gw };
      }
    }
    return null;
  }

  // Who answers ARP for `address` among the endpoints on this segment: its owner, or (proxy ARP) a router
  // that has a route to it out of a different interface.
  function answererFor(lab, derived, domain, address) {
    var i;
    for (i = 0; i < domain.length; i++) if (domain[i].ip === address) return domain[i];
    for (i = 0; i < domain.length; i++) {
      var e = domain[i];
      if (!isRouter(lab, e.device)) continue;
      var onward = egressFor(lab, derived, e.device, address);
      if (onward && onward.iface.iface !== e.iface) return e;
    }
    return null;
  }

  function endpoint(lab, e) {
    return { device: e.device, iface: e.iface, ip: e.ip, mac: arp.ifaceMac(lab.devices[e.device], e.iface) };
  }

  // Follow a packet from `deviceId` to the device that owns `target`.
  // -> { ok, hops: [{ from, to, arpTarget, needsArp }], dupAddr, noRouteAt (a transit router without a route) }
  function walk(lab, derived, deviceId, target) {
    var result = { ok: false, hops: [], dupAddr: [], noRouteAt: null, firstTarget: null };
    var current = deviceId;
    for (var n = 0; n < MAX_HOPS; n++) {
      var egress = egressFor(lab, derived, current, target);
      if (!egress) { if (current !== deviceId) result.noRouteAt = current; return result; }
      var from = endpoint(lab, egress.iface);
      if (!result.firstTarget) result.firstTarget = egress.arpTarget;
      var domain = l2.endpointsFrom(lab, derived, { device: current, iface: from.iface });
      var needsArp = !arp.lookup(lab.devices[current], egress.arpTarget);
      if (needsArp) {
        domain.forEach(function (e) {
          if (e.ip === from.ip) result.dupAddr.push({ deviceId: e.device, text: dupText(e.ip, e.iface, from.mac) });
        });
      }
      var answerer = answererFor(lab, derived, domain, egress.arpTarget);
      if (!answerer) return result;
      result.hops.push({ from: from, to: endpoint(lab, answerer), path: answerer.path, arpTarget: egress.arpTarget, needsArp: needsArp });
      current = answerer.device;
      if (ownsIp(lab, derived, current, target)) { result.ok = true; return result; }
      if (!isRouter(lab, current)) return result; // hosts and layer-2 switches do not forward
    }
    return result;
  }

  // -> { reachable, unreachable, arpNeeded, source, target, hops, dupAddr:[{deviceId, text}] }
  // `unreachable` means a router on the way had no route and said so (IOS prints U.U.U).
  function plan(lab, derived, sourceId, targetIp) {
    var result = { reachable: false, unreachable: false, arpNeeded: false, arpTarget: null, source: null, target: null, hops: [], dupAddr: [] };

    if (ownsIp(lab, derived, sourceId, targetIp)) { result.reachable = true; return result; }

    var there = walk(lab, derived, sourceId, targetIp);
    result.dupAddr = there.dupAddr;
    result.arpTarget = there.firstTarget;
    if (there.hops.length) result.source = there.hops[0].from;
    if (!there.ok && !there.noRouteAt) return result;

    // The reply, or the router's "unreachable" message, has to find its way back to the sender.
    var replier = there.ok ? there.hops[there.hops.length - 1].to.device : there.noRouteAt;
    var back = walk(lab, derived, replier, result.source.ip);
    if (!back.ok) return result;

    if (!there.ok) { result.unreachable = true; return result; }
    result.reachable = true;
    result.hops = there.hops;
    result.target = there.hops[there.hops.length - 1].to;
    result.arpNeeded = there.hops.some(function (h) { return h.needsArp; });
    return result;
  }

  // What traceroute sees: one entry per hop, in order.
  // -> [{ ip, unreachable }]  ip null = no answer (probe or its reply was lost).
  function trace(lab, derived, sourceId, targetIp) {
    if (ownsIp(lab, derived, sourceId, targetIp)) return { done: true, hops: [{ ip: targetIp, unreachable: false }] };
    var there = walk(lab, derived, sourceId, targetIp);
    var hops = there.hops.map(function (h) {
      var back = walk(lab, derived, h.to.device, there.hops[0].from.ip);
      return { ip: back.ok ? h.to.ip : null, unreachable: false };
    });
    // The router that had no route answers its own probe normally, then says "unreachable" to the next one.
    if (there.noRouteAt && hops.length && hops[hops.length - 1].ip) hops[hops.length - 1].unreachable = true;
    // Done only once the last router on the path has actually answered; otherwise traceroute keeps probing.
    var answered = !!(hops.length && hops[hops.length - 1].ip);
    return { done: answered && (there.ok || !!there.noRouteAt), hops: hops };
  }

  return { plan: plan, trace: trace };
});
