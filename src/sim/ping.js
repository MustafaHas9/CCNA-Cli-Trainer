// src/sim/ping.js — decides whether a ping gets an answer, and what ARP/duplicate-address side effects it has (ARCH §9.5). [P2-08]
CT.define('sim/ping', ['sim/l2-domain', 'sim/arp', 'sim/routing', 'sim/nat', 'sim/hsrp', 'sim/fhrp', 'model/acl', 'model/config'], function (l2, arp, routing, natSim, hsrp, fhrp, acl, modelConfig) {
  'use strict';

  var MAX_HOPS = 30;

  function dupText(address, ifName, sourcedBy) {
    return '%IP-4-DUPADDR: Duplicate address ' + address + ' on ' + ifName + ', sourced by ' + sourcedBy;
  }

  function ownsIp(lab, derived, deviceId, address) {
    return l2.l3Ifaces(lab, derived, deviceId).some(function (e) { return e.ip === address; }) ||
      hsrp.activeAddresses(lab.devices[deviceId]).concat(fhrp.activeAddresses(lab.devices[deviceId])).some(function (a) { return a.vip === address; });
  }

  function isRouter(lab, deviceId) { return modelConfig.canRoute(lab.devices[deviceId]); }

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
  function answererFor(lab, derived, domain, address, requester) {
    var i;
    for (i = 0; i < domain.length; i++) if (domain[i].ip === address) return domain[i];
    // VRRP's master and GLBP's forwarders answer for their virtual address.
    var shared = fhrp.resolveVip(lab, domain, address, requester);
    if (shared) return shared;
    // The active router of an HSRP group answers for the virtual address, with the virtual MAC.
    for (i = 0; i < domain.length; i++) {
      var virt = hsrp.activeAddresses(lab.devices[domain[i].device]).filter(function (a) { return a.vip === address && a.iface === domain[i].iface; })[0];
      if (virt) return Object.assign({}, domain[i], { vmac: virt.vmac });
    }
    // A NAT router answers for the inside-global addresses it can hand out.
    for (i = 0; i < domain.length; i++) {
      var running = lab.devices[domain[i].device].running;
      if (isRouter(lab, domain[i].device) && natSim.role(running, domain[i].iface) === 'outside' && natSim.ownedGlobals(running).indexOf(address) !== -1) return domain[i];
    }
    for (i = 0; i < domain.length; i++) {
      var e = domain[i];
      if (!isRouter(lab, e.device)) continue;
      var onward = egressFor(lab, derived, e.device, address);
      if (onward && onward.iface.iface !== e.iface) return e;
    }
    return null;
  }

  function endpoint(lab, e) {
    return { device: e.device, iface: e.iface, ip: e.ip, mac: e.vmac || arp.ifaceMac(lab.devices[e.device], e.iface) };
  }

  // The access list a router applies to a packet entering (dir 'in') or leaving (dir 'out') one of its interfaces.
  // -> null when no list applies, else { action, name, seq, device, iface, dir }. A list that does not exist permits everything.
  function filter(lab, result, deviceId, ifaceName, dir, pkt) {
    var config = lab.devices[deviceId].running;
    var group = config.interfaces[ifaceName] && config.interfaces[ifaceName].accessGroup;
    var name = group && group[dir];
    var list = name && acl.find(config, name);
    if (!list) return null;
    var verdict = acl.evaluate(list, pkt);
    if (verdict.entry) result.hits.push({ device: deviceId, name: name, seq: verdict.entry.seq });
    return { action: verdict.action, name: name, seq: verdict.entry ? verdict.entry.seq : null, device: deviceId, iface: ifaceName, dir: dir };
  }

  // Follow a packet (`template`: proto, src, ports...) from `deviceId` to the device that owns `target`.
  // -> { ok, hops: [{ from, to, arpTarget, needsArp }], dupAddr, noRouteAt (a transit router without a route),
  //      denied (an access list dropped it: { device, iface, dir, name }), hits: [{ device, name, seq }] }
  // 
// 'nat' ({ now, pending }) switches inside source NAT on; the packet is rewritten as it crosses a NAT router.
  // Dynamic ARP Inspection: the ARP request from rom and the reply from 	o must match the snooping bindings on every switch
  // that inspects the VLAN, unless they enter on a trusted port. -> null or { device, vlan } of the switch that dropped one.
  function daiDrop(lab, path, from, to) {
    function bound(sw, vlanId, port, e) {
      var mac = e.mac.toLowerCase();
      return (sw.runtime.snoopTable || []).some(function (b) { return b.mac === mac && b.ip === e.ip && b.port === port && b.vlan === vlanId; });
    }
    for (var i = 0; i < path.length; i++) {
      var step = path[i];
      var sw = lab.devices[step.device];
      if (!sw.running.arpInspect || sw.running.arpInspect.vlans.indexOf(step.vlan) === -1) continue;
      var checks = [[step.inPort, from], [step.outPort, to]];
      for (var k = 0; k < checks.length; k++) {
        var port = checks[k][0];
        if (!port || sw.running.interfaces[port].snoop.arpTrust) continue;
        if (!bound(sw, step.vlan, port, checks[k][1])) return { device: step.device, vlan: step.vlan };
      }
    }
    return null;
  }

  function walk(lab, derived, deviceId, target, template, nat) {
    var result = { ok: false, hops: [], dupAddr: [], noRouteAt: null, firstTarget: null, denied: null, hits: [], pkt: null, daiDrops: [] };
    var pkt = Object.assign({ dst: target }, template || {});
    result.pkt = pkt;
    var current = deviceId;
    var ingress = null; // the interface the packet came in on (null where it was originated)
    for (var n = 0; n < MAX_HOPS; n++) {
      var egress = egressFor(lab, derived, current, target);
      if (!egress) { if (current !== deviceId) result.noRouteAt = current; return result; }
      var from = endpoint(lab, egress.iface);
      if (!result.firstTarget) result.firstTarget = egress.arpTarget;
      if (!pkt.src) pkt.src = from.ip;
      if (nat && ingress !== null) {
        var translated = natSim.outbound(lab, current, ingress, egress.iface.iface, pkt, nat);
        if (translated.drop) return result;
        pkt.src = translated.src;
      }
      // Outbound lists do not filter what the router itself originates.
      if (current !== deviceId) {
        var out = filter(lab, result, current, egress.iface.iface, 'out', pkt);
        if (out && out.action === 'deny') { result.denied = out; return result; }
      }
      var domain = l2.endpointsFrom(lab, derived, { device: current, iface: from.iface });
      var needsArp = !arp.lookup(lab.devices[current], egress.arpTarget);
      if (needsArp) {
        domain.forEach(function (e) {
          if (e.ip === from.ip) result.dupAddr.push({ deviceId: e.device, text: dupText(e.ip, e.iface, from.mac) });
        });
      }
      var answerer = answererFor(lab, derived, domain, egress.arpTarget, current);
      if (!answerer) return result;
      if (needsArp) {
        var dropped = daiDrop(lab, answerer.path, from, endpoint(lab, answerer));
        if (dropped) { result.daiDrops.push(dropped); return result; }
      }
      result.hops.push({ from: from, to: endpoint(lab, answerer), path: answerer.path, arpTarget: egress.arpTarget, needsArp: needsArp });
      current = answerer.device;
      ingress = answerer.iface;
      var inbound = filter(lab, result, current, answerer.iface, 'in', pkt);
      if (inbound && inbound.action === 'deny') { result.denied = inbound; return result; }
      if (nat) { pkt.dst = natSim.inbound(lab, current, ingress, pkt, nat).dst; target = pkt.dst; }
      if (ownsIp(lab, derived, current, target)) { result.ok = true; return result; }
      if (!isRouter(lab, current)) return result; // hosts and layer-2 switches do not forward
    }
    return result;
  }

  // -> { reachable, unreachable, arpNeeded, source, target, hops, dupAddr:[{deviceId, text}] }
  // `unreachable` means a router on the way had no route and said so (IOS prints U.U.U).
  // opts.srcIp: the address the ping is sourced from ("ping X source Y"); default is the egress interface's.
  function plan(lab, derived, sourceId, targetIp, opts) {
    var result = { reachable: false, unreachable: false, prohibited: false, arpNeeded: false, arpTarget: null, source: null, target: null, hops: [], dupAddr: [], hits: [], daiDrops: [] };
    var srcIp = (opts && opts.srcIp) || null;
    var nat = { now: (opts && opts.now) || 0, pending: [] };
    result.nat = nat;

    if (ownsIp(lab, derived, sourceId, targetIp)) { result.reachable = true; return result; }

    var there = walk(lab, derived, sourceId, targetIp, { proto: 'icmp', icmp: 'echo', src: srcIp }, nat);
    result.dupAddr = there.dupAddr;
    result.arpTarget = there.firstTarget;
    result.hits = there.hits.slice();
    result.daiDrops = there.daiDrops.slice();
    if (there.hops.length) result.source = there.hops[0].from;
    if (!there.ok && !there.noRouteAt && !there.denied) return result;

    // The reply, or the router's "unreachable" message, has to find its way back to the sender.
    var last = there.hops[there.hops.length - 1];
    var replier = there.ok ? last.to.device : (there.denied ? there.denied.device : there.noRouteAt);
    var replyFrom = there.ok ? there.pkt.dst : last.to.ip; // after NAT, the inside local address answers
    result.replyFrom = replyFrom;
    // The reply goes to the source address as the far end saw it, which is the translated one when NAT rewrote it.
    var back = walk(lab, derived, replier, there.pkt.src, { proto: 'icmp', icmp: there.ok ? 'echo-reply' : 'unreachable', src: replyFrom }, nat);
    result.hits = result.hits.concat(back.hits);
    result.daiDrops = result.daiDrops.concat(back.daiDrops);
    if (!back.ok) return result;

    if (!there.ok) { result.unreachable = true; result.prohibited = !!there.denied; return result; }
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
    var nat = { now: 0, pending: [] };
    var there = walk(lab, derived, sourceId, targetIp, { proto: 'udp', sport: 49152, dport: 33434 }, nat);
    var hops = there.hops.map(function (h) {
      var back = walk(lab, derived, h.to.device, there.pkt.src, { proto: 'icmp', icmp: 'time-exceeded', src: h.to.ip }, nat);
      return { ip: back.ok ? h.to.ip : null, unreachable: false, prohibited: false };
    });
    // An access list dropped the probe: inbound, the router answers "!A" in place of its normal reply;
    // outbound, it answers normally and then "!A" to the next probe.
    if (there.denied && hops.length && hops[hops.length - 1].ip) {
      var lastHop = hops[hops.length - 1];
      if (there.denied.dir === 'in') lastHop.deniedHere = true; else lastHop.prohibited = true;
      return { done: true, hops: hops };
    }
    // The router that had no route answers its own probe normally, then says "unreachable" to the next one.
    if (there.noRouteAt && hops.length && hops[hops.length - 1].ip) hops[hops.length - 1].unreachable = true;
    // Done only once the last router on the path has actually answered; otherwise traceroute keeps probing.
    var answered = !!(hops.length && hops[hops.length - 1].ip);
    return { done: answered && (there.ok || !!there.noRouteAt), hops: hops };
  }

  // Would this packet get through? -> { delivered, denied, hops }. No replies are modelled (a one-way check).
  function flow(lab, derived, sourceId, targetIp, pkt) {
    var there = walk(lab, derived, sourceId, targetIp, pkt, { now: 0, pending: [] });
    return { delivered: there.ok, denied: there.denied, hops: there.hops };
  }

  return { plan: plan, trace: trace, flow: flow };
});
