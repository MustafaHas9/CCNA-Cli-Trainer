// src/app/lab-controller.js — the change pipeline: config change -> derive -> diff -> console messages, the
// per-device ctx.lab facade, and reload/boot orchestration (ARCHITECTURE §4.5, §5.3, §6.13, §9.3). [P1-12, P1-13, P2-04]
CT.define('app/lab-controller', ['sim/derive', 'sim/events', 'sim/link-state', 'sim/cdp', 'sim/lldp', 'sim/syslog', 'sim/arp', 'sim/ping', 'sim/dhcp', 'sim/nat', 'sim/ntp', 'sim/port-security', 'sim/hsrp', 'sim/fhrp', 'sim/vtp', 'sim/ipv6', 'sim/routing', 'sim/mac-table', 'sim/stp', 'sim/channel', 'sim/ospf', 'sim/ospfv3', 'sim/eigrp', 'sim/bgp', 'sim/stp-guards', 'model/vlan', 'engine/running-config', 'engine/config-loader', 'model/config', 'util/ipv6'], function (derive, events, linkState, cdp, lldp, syslog, arp, ping, dhcp, natSim, ntpSim, portSec, hsrp, fhrp, vtpSim, ipv6Sim, routing, macTable, stp, channel, ospf, ospfv3, eigrp, bgp, stpGuards, vlan, runningConfig, configLoader, modelConfig, v6) {
  'use strict';

  // How long a reloading device stays down: its peers see the link drop, then come back up.
  var BOOT_MS = 3000;
  var CDP_TICK_MS = 60000;
  var LINEPROTO_UP_DELAY_MS = 1000;
  var ADJACENCY_UP_DELAY_MS = 4000;  // hello exchange and database sync
  var DEAD_TIMER_MS = 40000;
  var DHCP_RETRY_MS = 3100;   // just after the client's offer wait

  // createLab(lab, registry, clock) -> { forDevice(id) -> { lab, hooks }, attach(id, session) }.
  // A change on one device is diffed across the whole lab: the device's own messages join the burst of the
  // command that caused them, everyone else's (and anything delayed) is delivered later through session.deliver.
  // Without a clock (single device, no peers) nothing is ever scheduled.
  function createLab(lab, registry, clock) {
    var prev = derive.deriveLab(lab);
    var sessions = {};

    function specsList() { return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; }); }

    function now() { return clock ? clock.now() : 0; }

    // Remember when each port's line protocol came up (CDP holdtimes count from there).
    function trackProtocol(next) {
      Object.keys(lab.devices).forEach(function (id) {
        var counters = lab.devices[id].runtime.counters;
        Object.keys(next[id]).forEach(function (port) {
          var c = counters[port] || (counters[port] = {});
          var wasUp = prev[id][port] && prev[id][port].protocol === 'up';
          if (next[id][port].protocol === 'up' && !wasUp) c.protocolUpAt = now() + LINEPROTO_UP_DELAY_MS;
          if (next[id][port].protocol !== 'up') c.protocolUpAt = null;
        });
      });
    }

    function protocolUpAt(id, port) {
      var c = lab.devices[id].runtime.counters[port];
      return c ? c.protocolUpAt : null;
    }

    // Remember when each port's duplex mismatch began, so its error counters can grow with time.
    function trackMismatch(next) {
      Object.keys(lab.devices).forEach(function (id) {
        var counters = lab.devices[id].runtime.counters;
        Object.keys(next[id]).forEach(function (port) {
          var c = counters[port] || (counters[port] = {});
          if (next[id][port].mismatch && c.mismatchSince == null) c.mismatchSince = now();
          if (!next[id][port].mismatch && c.mismatchSince != null) {
            c.accruedMs = (c.accruedMs || 0) + now() - c.mismatchSince;
            c.mismatchSince = null;
          }
        });
      });
    }

    // A lab that loads with links already up (restored config) counts them as having just come up.
    Object.keys(lab.devices).forEach(function (id) {
      Object.keys(prev[id]).forEach(function (port) {
        if (prev[id][port].protocol !== 'up') return;
        var counters = lab.devices[id].runtime.counters;
        (counters[port] || (counters[port] = {})).protocolUpAt = now();
      });
    });

    macTable.learnFromCdp(lab, prev, now());

    function later(id, text, delayMs) {
      if (!clock || !sessions[id]) return;
      clock.schedule(delayMs, function () { sessions[id].deliver(text); });
    }

    // Remember when each learned route and OSPF neighbour first appeared, so "show" can print how old it is.
    function trackLearned(derived) {
      Object.keys(lab.devices).forEach(function (id) {
        var device = lab.devices[id];
        if (!modelConfig.canRoute(device)) return;
        var routes = device.runtime.routeSeen || (device.runtime.routeSeen = {});
        var neighbors = device.runtime.neighborSeen || (device.runtime.neighborSeen = {});
        var liveRoutes = {};
        var liveNeighbors = {};
        routing.table(lab, derived, id).forEach(function (r) {
          if (r.code !== 'O' && r.code !== 'D' && r.code !== 'B') return;
          var k = r.network + '/' + r.mask + '|' + r.nextHop;
          liveRoutes[k] = true;
          if (routes[k] === undefined) routes[k] = now();
        });
        var info = ospf.compute(lab, derived)[id];
        ((info && info.neighbors) || []).forEach(function (n) {
          var k = n.iface + '|' + n.rid;
          liveNeighbors[k] = true;
          if (neighbors[k] === undefined) neighbors[k] = now();
        });
        Object.keys(routes).forEach(function (k) { if (!liveRoutes[k]) delete routes[k]; });
        Object.keys(neighbors).forEach(function (k) { if (!liveNeighbors[k]) delete neighbors[k]; });
      });
    }

    // opts: { source, log } the device whose command changed things; { quiet } a rebooting device says nothing;
    // { boot } a device that just finished booting.
    var dhcpTimer = false;
    var secTimer = null;
    var hsrpTimer = null;
    var fhrpTimer = null;

    function publish(opts) {
      var next = derive.deriveLab(lab);
      // DHCP clients get (or lose) their addresses; that can change links' layer 3, so derive again until it settles.
      for (var round = 0; round < 4; round++) {
        var leased = dhcp.reconcile(lab, next, now());
        leased.events.forEach(function (e) { later(e.device, e.text, 0); });
        if (leased.waiting && clock && !dhcpTimer) {
          dhcpTimer = true;
          clock.schedule(DHCP_RETRY_MS, function () { dhcpTimer = false; publish({}); });
        }
        var secured = portSec.reconcile(lab, next, now());
        secured.events.forEach(function (e) { later(e.device, e.text, 0); });
        if (secured.nextAt !== null && clock && secTimer !== secured.nextAt) {
          secTimer = secured.nextAt;
          clock.schedule(secured.nextAt - now() + 50, function () { secTimer = null; publish({}); });
        }
        var guarded = stpGuards.reconcile(lab, next);
        guarded.events.forEach(function (e) { later(e.device, e.text, 0); });
        var synced = vtpSim.reconcile(lab, next, now());
        var standby = hsrp.reconcile(lab, next, now());
        standby.events.forEach(function (e) { later(e.device, e.text, 0); });
        if (standby.nextAt !== null && clock && hsrpTimer !== standby.nextAt) {
          hsrpTimer = standby.nextAt;
          clock.schedule(standby.nextAt - now() + 50, function () { hsrpTimer = null; publish({}); });
        }
        var shared = fhrp.reconcile(lab, next, now());
        shared.events.forEach(function (e) { later(e.device, e.text, 0); });
        if (shared.nextAt !== null && clock && fhrpTimer !== shared.nextAt) {
          fhrpTimer = shared.nextAt;
          clock.schedule(shared.nextAt - now() + 50, function () { fhrpTimer = null; publish({}); });
        }
        if (!leased.changed && !secured.changed && !synced.changed) break;
        next = derive.deriveLab(lab);
      }
      Object.keys(lab.devices).forEach(function (id) {
        if (id === opts.quiet) return;
        var dev = lab.devices[id];
        var before = Object.assign({}, prev[id]);
        // A Port-channel that did not exist yet starts down, so its coming up is announced.
        Object.keys(next[id]).forEach(function (name) {
          if (modelConfig.isPortChannel(name) && !before[name]) before[name] = { status: 'down', protocol: 'down' };
          // A new Loopback is announced as a local change, like a port brought up by hand.
          if (modelConfig.isLoopback(name) && !before[name]) before[name] = { admin: 'down', status: 'down', protocol: 'down' };
        });
        events.diffDevice(before, next[id], modelConfig.interfaceNames(dev.profile, dev.running), id === opts.boot).forEach(function (e) {
          if (id === opts.source && e.delayMs === 0 && opts.log) opts.log(e.text);
          else later(id, e.text, e.delayMs);
        });
      });
      // OSPF adjacencies reaching or leaving FULL are announced on the console (OSPFv2 first, then OSPFv3).
      [{ sim: ospf, say: syslog.ospfAdjacency }, { sim: ospfv3, say: syslog.ospfv3Adjacency }].forEach(function (proto) {
      var oldOspf = proto.sim.compute(lab, prev);
      var newOspf = proto.sim.compute(lab, next);
      Object.keys(lab.devices).forEach(function (id) {
        if (id === opts.quiet) return;
        function full(table) {
          var set = {};
          ((table[id] && table[id].neighbors) || []).forEach(function (n) { if (n.state === 'FULL') set[n.iface + '|' + n.rid] = n; });
          return set;
        }
        var before = full(oldOspf);
        var after = full(newOspf);
        var pid = (newOspf[id] || oldOspf[id] || {}).pid;
        Object.keys(after).forEach(function (k) {
          if (!before[k]) later(id, proto.say(pid, after[k].rid, after[k].iface, 'LOADING', 'FULL', 'Loading Done'), ADJACENCY_UP_DELAY_MS);
        });
        Object.keys(before).forEach(function (k) {
          if (after[k]) return;
          var down = !next[id][before[k].iface] || next[id][before[k].iface].protocol !== 'up';
          later(id, proto.say(pid, before[k].rid, before[k].iface, 'FULL', 'DOWN', down ? 'Neighbor Down: Interface down or detached' : 'Neighbor Down: Dead timer expired'), down ? 0 : DEAD_TIMER_MS);
        });
      });
      });
      // EIGRP neighbours coming up or going away (%DUAL-5-NBRCHANGE).
      (function () {
        var oldE = eigrp.compute(lab, prev);
        var newE = eigrp.compute(lab, next);
        Object.keys(lab.devices).forEach(function (id) {
          if (id === opts.quiet) return;
          function set(table) { var s = {}; ((table[id] && table[id].neighbors) || []).forEach(function (n) { s[n.iface + '|' + n.address] = n; }); return s; }
          var before = set(oldE);
          var after = set(newE);
          var as = (newE[id] || oldE[id] || {}).as;
          Object.keys(after).forEach(function (k) { if (!before[k]) later(id, syslog.eigrpAdjacency(as, after[k].address, after[k].iface, true, 'new adjacency'), ADJACENCY_UP_DELAY_MS); });
          Object.keys(before).forEach(function (k) {
            if (after[k]) return;
            var down = !next[id][before[k].iface] || next[id][before[k].iface].protocol !== 'up';
            later(id, syslog.eigrpAdjacency(as, before[k].address, before[k].iface, false, down ? 'interface down' : 'holding time expired'), down ? 0 : DEAD_TIMER_MS);
          });
        });
      })();
      // BGP sessions reaching or leaving Established (%BGP-5-ADJCHANGE).
      (function () {
        function sessions(d) {
          var out = {};
          var table = bgp.compute(lab, d, function (l, dd, id) { return routing.baseTable(l, dd, id); });
          Object.keys(table).forEach(function (id) { out[id] = {}; table[id].neighbors.forEach(function (n) { if (n.state === 'Established') out[id][n.ip] = n; }); });
          return out;
        }
        var oldB = sessions(prev);
        var newB = sessions(next);
        Object.keys(lab.devices).forEach(function (id) {
          if (id === opts.quiet) return;
          var before = oldB[id] || {};
          var after = newB[id] || {};
          Object.keys(after).forEach(function (k) { if (!before[k]) later(id, syslog.bgpAdjacency(k, true), ADJACENCY_UP_DELAY_MS); });
          Object.keys(before).forEach(function (k) { if (!after[k]) later(id, syslog.bgpAdjacency(k, false, 'BGP Notification sent'), 0); });
        });
      })();
      trackMismatch(next);
      trackLearned(next);
      trackProtocol(next);
      // A link coming up is heard by CDP right after its line protocol, so switches learn the peer's MAC then.
      var newlyUp = Object.keys(lab.devices).some(function (id) {
        return Object.keys(next[id]).some(function (port) { return next[id][port].protocol === 'up' && !(prev[id][port] && prev[id][port].protocol === 'up'); });
      });
      if (newlyUp && clock) clock.schedule(LINEPROTO_UP_DELAY_MS, function () { macTable.learnFromCdp(lab, derive.deriveLab(lab), now()); });
      prev = next;
    }

    function forDevice(id) {
      var device = lab.devices[id];
      function renderedBody() { return runningConfig.renderBody(device.profile, device.running, specsList()).join('\n'); }

      var facade = {
        renderRunning: function () { return runningConfig.render(device.profile, device.running, specsList()); },
        ifaceMac: function (port) { return arp.ifaceMac(device, port); },
        isHost: function (deviceId) { return lab.devices[deviceId].profile.model === 'pc'; },
        derived: function () { return derive.deriveLab(lab)[id]; },
        iface: function (name) { return derive.deriveLab(lab)[id][name]; },
        // ping: plan the replies (no side effects), then commit the ARP entries and duplicate-address logs.
        planPing: function (targetIp, srcIp) { return ping.plan(lab, derive.deriveLab(lab), id, targetIp, { srcIp: srcIp || null, now: now() }); },
        // A ping source: an interface name (its address) or one of this device's own addresses; null when neither.
        sourceAddress: function (spec) {
          var all = device.running.interfaces;
          if (all[spec]) return all[spec].ip ? all[spec].ip.address : null;
          return Object.keys(all).some(function (n) { return all[n].ip && all[n].ip.address === spec; }) ? spec : null;
        },
        // Access list match counters ({ listName: { seq: count } }) tick on the router that evaluated the entry.
        recordAclHits: function (plan) {
          (plan.hits || []).forEach(function (h) {
            var rt = lab.devices[h.device].runtime;
            var lists = rt.aclHits || (rt.aclHits = {});
            var counts = lists[h.name] || (lists[h.name] = {});
            counts[h.seq] = (counts[h.seq] || 0) + 1;
          });
        },
        // Packets Dynamic ARP Inspection dropped on this switch, by VLAN.
        daiStats: function () { return device.runtime.daiStats || {}; },
        // DHCP snooping binding table of this switch.
        snoopBindings: function () { return dhcp.snoopBindings(lab, derive.deriveLab(lab), id, now()); },
        // Port security: the secure addresses of one port, and its violation counters.
        secureAddresses: function (port) { return portSec.secureAddresses(device, port, now()); },
        portSecState: function (port) { return (device.runtime.portSec || {})[port] || null; },
        errdisabled: function () { return device.runtime.errdisabled || {}; },
        // IPv6: ping planning, the routing table, addresses and the neighbour cache.
        planPing6: function (target) { return ipv6Sim.plan(lab, derive.deriveLab(lab), id, v6.parse(target), { now: now() }); },
        commitPing6: function (plan) { ipv6Sim.commit(lab, derive.deriveLab(lab), plan, now()); },
        ipv6Table: function () { return ipv6Sim.table(lab, derive.deriveLab(lab), id); },
        ipv6Addresses: function (name) { return ipv6Sim.addressesOf(lab, derive.deriveLab(lab), id, name); },
        ipv6Neighbors: function () { return ipv6Sim.neighbors(device, now()); },
        // HSRP: the state of every group on this router ([{ iface, group, state, ... }]), plus the tracked objects.
        hsrpGroups: function () {
          var table = device.runtime.hsrp || {};
          return Object.keys(table).map(function (k) { return table[k]; });
        },
        // VRRP / GLBP: the group records of one protocol on this router.
        fhrpGroups: function (proto) {
          var table = device.runtime.fhrp || {};
          return Object.keys(table).map(function (k) { return table[k]; }).filter(function (r) { return r.proto === proto; });
        },
        trackState: function (trackId) {
          var t = device.running.tracks.filter(function (x) { return x.id === trackId; })[0];
          var st = t && derive.deriveLab(lab)[id][t.iface];
          return t ? { iface: t.iface, up: !!st && st.protocol === 'up' } : null;
        },
        // NTP: which servers answer, and whether this clock is synchronised.
        ntpStatus: function () { return ntpSim.status(lab, derive.deriveLab(lab), id, now()); },
        // This router's NAT table: configured static mappings first, then the live entries, and the counters.
        natTable: function () {
          var live = natSim.entries(lab, id, now());
          var state = device.runtime.nat || { hits: 0, misses: 0, expired: 0, peak: 0, peakAt: 0 };
          return { statics: device.running.nat.static, entries: live, hits: state.hits, misses: state.misses, expired: state.expired, peak: state.peak, peakAgo: now() - state.peakAt };
        },
        clearNat: function () { if (device.runtime.nat) device.runtime.nat.entries = []; },
        // This server's bindings (address, client MAC and identifier, expiry) and this client's leases.
        dhcpBindings: function () { return (device.runtime.dhcpBindings || []).filter(function (b) { return b.end > now(); }); },
        aclHits: function () { return device.runtime.aclHits || {}; },
        clearAclHits: function (name) { if (!name) device.runtime.aclHits = {}; else if (device.runtime.aclHits) delete device.runtime.aclHits[name]; },
        commitPing: function (plan, count) {
          (plan.daiDrops || []).forEach(function (d) {
            var stats = lab.devices[d.device].runtime.daiStats || (lab.devices[d.device].runtime.daiStats = {});
            stats[d.vlan] = (stats[d.vlan] || 0) + (count || 5);
          });
          var natDevices = {};
          plan.nat.pending.forEach(function (e) { natDevices[e.device] = true; });
          Object.keys(natDevices).forEach(function (deviceId) { natSim.commit(lab, deviceId, plan.nat, count || 5); });
          plan.hops.forEach(function (hop) {
            if (!hop.needsArp) return;
            arp.learn(lab.devices[hop.from.device], hop.arpTarget, hop.to.mac, hop.from.iface, now());
            arp.learn(lab.devices[hop.to.device], hop.from.ip, hop.from.mac, hop.to.iface, now());
          });
          plan.dupAddr.forEach(function (d) { later(d.deviceId, d.text, 0); });
          macTable.learnFromPing(lab, derive.deriveLab(lab), plan, now());
        },
        // The routing table; learned routes carry how long (ms) they have been installed.
        routeTable: function () {
          var derived = derive.deriveLab(lab);
          trackLearned(derived);
          var seen = device.runtime.routeSeen;
          return routing.table(lab, derived, id).map(function (r) {
            if (r.code === 'O' || r.code === 'D' || r.code === 'B') r.age = now() - seen[r.network + '/' + r.mask + '|' + r.nextHop];
            return r;
          });
        },
        traceRoute: function (targetIp) { return ping.trace(lab, derive.deriveLab(lab), id, targetIp); },
        ospfRouterId: function (deviceId) { var i = ospf.compute(lab, derive.deriveLab(lab))[deviceId]; return i ? i.rid : null; },
        // This router's OSPF view (sim/ospf.js) and the current time, for timers.
        ospf: function () {
          var derived = derive.deriveLab(lab);
          trackLearned(derived);
          var info = ospf.compute(lab, derived)[id] || null;
          if (info) info.neighbors.forEach(function (n) { n.upFor = now() - device.runtime.neighborSeen[n.iface + '|' + n.rid]; });
          return { info: info, now: now() };
        },
        // This router's EIGRP view (sim/eigrp.js): neighbours get an uptime.
        eigrp: function () {
          var info = eigrp.compute(lab, derive.deriveLab(lab))[id] || null;
          var seen = device.runtime.eigrpSeen || (device.runtime.eigrpSeen = {});
          var live = {};
          if (info) info.neighbors.forEach(function (n) {
            var k = n.iface + '|' + n.address;
            live[k] = true;
            if (seen[k] === undefined) seen[k] = now();
            n.upFor = now() - seen[k];
          });
          Object.keys(seen).forEach(function (k) { if (!live[k]) delete seen[k]; });
          return { info: info, now: now() };
        },
        // This router's BGP view (sim/bgp.js): neighbours get an uptime.
        bgp: function () {
          var info = bgp.compute(lab, derive.deriveLab(lab), function (l, dd, i) { return routing.baseTable(l, dd, i); })[id] || null;
          var seen = device.runtime.bgpSeen || (device.runtime.bgpSeen = {});
          var live = {};
          if (info) info.neighbors.forEach(function (n) {
            if (n.state !== 'Established') return;
            live[n.ip] = true;
            if (seen[n.ip] === undefined) seen[n.ip] = now();
            n.upFor = now() - seen[n.ip];
          });
          Object.keys(seen).forEach(function (k) { if (!live[k]) delete seen[k]; });
          return { info: info, now: now() };
        },
        ospfv3RouterId: function (deviceId) { var i = ospfv3.compute(lab, derive.deriveLab(lab))[deviceId]; return i ? i.rid : null; },
        // This router's OSPFv3 view (sim/ospfv3.js) and the current time, for timers.
        ospfv3: function () { return { info: ospfv3.compute(lab, derive.deriveLab(lab))[id] || null, now: now() }; },
        arpTable: function () { return arp.table(device, now()); },
        // The switch's dynamic MAC table: [{ vlan, mac, port, learnedAt }].
        macTable: function () {
          var learned = macTable.entries(device, now());
          if (device.profile.kind !== 'switch') return learned;
          // Secure addresses show up as static entries; a learned entry for the same address is hidden.
          var secure = [];
          modelConfig.listInterfaceNames(device.profile).forEach(function (port) {
            portSec.secureAddresses(device, port, now()).forEach(function (a) { secure.push({ vlan: a.vlan, mac: a.mac, port: port, static: true }); });
          });
          return secure.concat(learned.filter(function (e) { return !secure.some(function (s) { return s.mac === e.mac && s.vlan === e.vlan; }); }));
        },
        // Operational trunking of a switch port: 'trunk' or 'access'.
        portMode: function (name) {
          var derived = derive.deriveLab(lab);
          var peer = derived[id][name].peer;
          if (modelConfig.isPortChannel(name)) {
            var group = channel.compute(lab, derived)[id].groups[modelConfig.groupOf(name)];
            peer = group && group.bundled.length ? derived[id][group.bundled[0]].peer : null;
          }
          return vlan.operMode(lab, device, name, peer);
        },
        // This switch's EtherChannel groups (sim/channel.js).
        etherchannel: function () { return channel.compute(lab, derive.deriveLab(lab))[id]; },
        // This switch's view of one VLAN's spanning tree (null when it runs none), and the VLANs that have one.
        stpInstance: function (v) { return stp.instance(lab, derive.deriveLab(lab), v)[id] || null; },
        stpVlans: function () { return stp.vlansOf(lab, derive.deriveLab(lab), id); },
        clearMac: function (filter) { macTable.clear(device, filter); },
        // CDP neighbours visible from this device (sim/cdp.js).
        cdpNeighbors: function () { return cdp.neighbors(lab, derive.deriveLab(lab), id, now(), protocolUpAt); },
        // LLDP neighbours heard by this device (sim/lldp.js); chassis id is the neighbour's base MAC.
        lldpNeighbors: function () { return lldp.neighbors(lab, derive.deriveLab(lab), id, now(), protocolUpAt, function (deviceId) { var d = lab.devices[deviceId]; return d.profile.baseMac || arp.ifaceMac(d, modelConfig.listInterfaceNames(d.profile)[0]).toLowerCase(); }); },
        // Mismatch error counters for a port: { runts, crc, inputErrors, collisions, lateCollision }.
        counters: function (name) {
          var c = device.runtime.counters[name] || {};
          var elapsed = (c.accruedMs || 0) + (c.mismatchSince != null ? now() - c.mismatchSince : 0);
          var oper = derive.deriveLab(lab)[id][name].oper;
          return linkState.mismatchCounters(oper ? oper.duplex : 'full', elapsed);
        },

        // NVRAM (ARCHITECTURE §5.4, §15): startupText is stored and replayed as plain text, never re-rendered.
        isModified: function () { return device.startupText !== renderedBody(); },
        saveStartup: function () { device.startupText = renderedBody(); },
        eraseVlans: function () { delete device.flash.vlans; },
        eraseStartup: function () { device.startupText = null; },
        // "copy startup-config running-config": replay onto the current tree, no reset (a merge).
        mergeStartupIntoRunning: function () {
          if (!device.startupText) return { errors: [] };
          var result = configLoader.replay(device, device.startupText, registry);
          prev = derive.deriveLab(lab);
          return result;
        },
        // "reload": the device goes down (its peers are told), comes back with a fresh tree plus startupText,
        // and announces its own ports once the boot time has passed.
        reload: function () {
          device.runtime.state = 'booting';
          device.runtime.arp = [];
          device.runtime.macTable = [];
          device.running = modelConfig.createDefaultTree(device.profile);
          // 'all-up': a saved config omits "shutdown" for ports that were up, so absence means up (ARCH §5.4).
          if (device.startupText) configLoader.replay(device, device.startupText, registry, { baseline: 'all-up' });
          publish({ quiet: id });
          function finish() {
            device.runtime.state = 'running';
            publish({ boot: id });
          }
          if (clock) clock.schedule(BOOT_MS, finish); else finish();
        }
      };

      function configChanged(dev, kind, log) { publish({ source: id, log: log }); }

      return { lab: facade, hooks: { configChanged: configChanged } };
    }

    // Every CDP interval, each end of a duplex-mismatched cable with CDP on at both ends logs it (ARCH §9.2 rule 7).
    if (clock) {
      clock.scheduleRepeating(CDP_TICK_MS, function () {
        var derived = derive.deriveLab(lab);
        macTable.learnFromCdp(lab, derived, now());
        cdp.nativeMismatches(lab, derived).forEach(function (r) {
          later(r.deviceId, syslog.nativeMismatch(r.port, r.vlan, r.peerHost, r.peerPort, r.peerVlan), 0);
        });
        cdp.mismatchReports(lab, derived).forEach(function (r) {
          later(r.deviceId, syslog.duplexMismatch(r.port, r.localHalf, r.peerHost, r.peerPort, r.peerHalf), 0);
        });
      });
    }

    return { forDevice: forDevice, attach: function (id, session) { sessions[id] = session; } };
  }

  // Single-device convenience (the Phase 1 sandbox): create(device, registry) -> { lab, hooks }.
  function create(device, registry) {
    var single = { devices: {}, links: [], layout: {}, nextIds: { device: 2, link: 1 }, version: 0 };
    single.devices[device.id] = device;
    return createLab(single, registry, null).forDevice(device.id);
  }

  return { create: create, createLab: createLab, BOOT_MS: BOOT_MS };
});
