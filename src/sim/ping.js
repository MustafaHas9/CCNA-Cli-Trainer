// src/sim/ping.js — decides whether a ping gets an answer, and what ARP/duplicate-address side effects it has (ARCH §9.5). [P2-08]
CT.define('sim/ping', ['sim/l2-domain', 'sim/arp'], function (l2, arp) {
  'use strict';

  function dupText(address, ifName, sourcedBy) {
    return '%IP-4-DUPADDR: Duplicate address ' + address + ' on ' + ifName + ', sourced by ' + sourcedBy;
  }

  // The interface (and ARP target) a device uses to reach `target`: a directly connected subnet, or - on a switch -
  // its default gateway when that is inside an up/up SVI's subnet. Phase 2 has no routing table.
  function egressFor(lab, derived, deviceId, target) {
    var ifaces = l2.l3Ifaces(lab, derived, deviceId);
    for (var i = 0; i < ifaces.length; i++) {
      if (l2.sameSubnet(ifaces[i].ip, target, ifaces[i].mask)) return { iface: ifaces[i], arpTarget: target };
    }
    var device = lab.devices[deviceId];
    var gw = device.profile.kind === 'switch' ? device.running.ip.defaultGateway : null;
    if (gw) {
      for (var j = 0; j < ifaces.length; j++) {
        if (l2.sameSubnet(ifaces[j].ip, gw, ifaces[j].mask)) return { iface: ifaces[j], arpTarget: gw };
      }
    }
    return null;
  }

  function ownsIp(lab, derived, deviceId, address) {
    return l2.l3Ifaces(lab, derived, deviceId).some(function (e) { return e.ip === address; });
  }

  // -> { reachable, arpNeeded, arpTarget, source, target, dupAddr:[{deviceId, text}] }
  function plan(lab, derived, sourceId, targetIp) {
    var result = { reachable: false, arpNeeded: false, arpTarget: null, source: null, target: null, dupAddr: [] };

    if (ownsIp(lab, derived, sourceId, targetIp)) { result.reachable = true; return result; }

    var egress = egressFor(lab, derived, sourceId, targetIp);
    if (!egress) return result;
    var src = egress.iface;
    var srcMac = arp.ifaceMac(lab.devices[sourceId], src.iface);
    result.source = { device: sourceId, iface: src.iface, ip: src.ip, mac: srcMac };
    result.arpTarget = egress.arpTarget;

    var domain = l2.endpointsFrom(lab, derived, { device: sourceId, iface: src.iface });
    var needsArp = !arp.lookup(lab.devices[sourceId], egress.arpTarget);
    if (needsArp) {
      domain.forEach(function (e) {
        if (e.ip === src.ip) result.dupAddr.push({ deviceId: e.device, text: dupText(e.ip, e.iface, srcMac) });
      });
    }

    var answerer = null;
    domain.forEach(function (e) { if (!answerer && e.ip === egress.arpTarget) answerer = e; });
    if (!answerer) return result;
    // The answering device must own the final target (no forwarding yet) and be able to reply into the source's subnet.
    if (!ownsIp(lab, derived, answerer.device, targetIp)) return result;
    if (!l2.sameSubnet(answerer.ip, src.ip, answerer.mask)) return result;

    result.target = { device: answerer.device, iface: answerer.iface, ip: answerer.ip, mac: arp.ifaceMac(lab.devices[answerer.device], answerer.iface) };
    result.reachable = true;
    result.arpNeeded = needsArp;
    return result;
  }

  return { plan: plan };
});
