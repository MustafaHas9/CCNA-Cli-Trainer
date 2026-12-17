// src/sim/nat.js — inside source NAT: which translation a packet gets, and the live translation table. [P4-10]
CT.define('sim/nat', ['model/acl', 'util/ip'], function (acl, ip) {
  'use strict';

  var ICMP_TIMEOUT_MS = 60 * 1000;
  var DYNAMIC_TIMEOUT_MS = 24 * 60 * 60 * 1000;

  // The router's live entries (created by traffic, not configuration). Entries expire unless they are used again.
  function entries(lab, deviceId, now) {
    var state = lab.devices[deviceId].runtime.nat;
    if (!state) return [];
    return state.entries.filter(function (e) { return now - e.last < (e.proto ? ICMP_TIMEOUT_MS : DYNAMIC_TIMEOUT_MS); });
  }

  function ifaceAddress(config, name) {
    var ifc = config.interfaces[name];
    return ifc && ifc.ip ? ifc.ip.address : null;
  }

  function poolAddresses(pool) {
    var out = [];
    for (var v = ip.parse(pool.start); v <= ip.parse(pool.end) && out.length < 1024; v++) out.push(ip.format(v));
    return out;
  }

  function role(config, ifaceName) {
    var ifc = config.interfaces[ifaceName];
    return ifc && ifc.nat ? ifc.nat : null;
  }

  // Every inside-global address a rule or static mapping could hand out on this router (for answering ARP).
  function ownedGlobals(config) {
    var nat = config.nat;
    if (!nat) return [];
    var out = nat.static.map(function (s) { return s.global; });
    nat.rules.forEach(function (r) {
      var pool = r.pool && nat.pools.filter(function (p) { return p.name === r.pool; })[0];
      if (pool) out = out.concat(poolAddresses(pool));
    });
    return out;
  }

  // ctx: { now, pending: [] } shared by the outbound and the return leg of one exchange.
  function live(lab, deviceId, ctx) {
    return entries(lab, deviceId, ctx.now).concat(ctx.pending.filter(function (e) { return e.device === deviceId && !e.refresh; }));
  }

  // A packet from an inside interface leaving an outside interface: -> { src } (maybe rewritten) or { drop: true }.
  function outbound(lab, deviceId, ingressIface, egressIface, pkt, ctx) {
    var config = lab.devices[deviceId].running;
    var nat = config.nat;
    if (!nat || role(config, ingressIface) !== 'inside' || role(config, egressIface) !== 'outside') return { src: pkt.src };

    var global = null;
    var overload = false;
    var i;
    for (i = 0; i < nat.static.length; i++) if (nat.static[i].local === pkt.src) global = nat.static[i].global;
    var rule = null;
    if (!global) {
      for (i = 0; i < nat.rules.length && !rule; i++) {
        var list = acl.find(config, nat.rules[i].acl);
        if (list && acl.evaluate(list, pkt).action === 'permit') rule = nat.rules[i];
      }
      if (!rule) return { src: pkt.src };
      overload = !!rule.overload;
      if (rule.interface) {
        global = ifaceAddress(config, rule.interface);
        overload = true;
      } else {
        var pool = nat.pools.filter(function (p) { return p.name === rule.pool; })[0];
        if (!pool) return { src: pkt.src };
        var taken = live(lab, deviceId, ctx).filter(function (e) { return !e.proto; });
        var mine = taken.filter(function (e) { return e.inLocal === pkt.src; })[0];
        if (mine) global = mine.inGlobal;
        else if (overload) global = poolAddresses(pool)[0];
        else {
          var used = taken.map(function (e) { return e.inGlobal; }).concat(nat.static.map(function (s) { return s.global; }));
          global = poolAddresses(pool).filter(function (a) { return used.indexOf(a) === -1; })[0];
        }
      }
      if (!global) return { drop: true };
    }

    // The base entry ("---") for dynamic mappings, and one per flow with the ICMP identifier as the "port".
    var state = lab.devices[deviceId].runtime.nat;
    var existing = live(lab, deviceId, ctx);
    if (rule && !existing.some(function (e) { return !e.proto && e.inLocal === pkt.src; }) && !overload) {
      ctx.pending.push({ device: deviceId, proto: null, inLocal: pkt.src, inGlobal: global, outLocal: null, outGlobal: null, id: null, last: ctx.now, created: ctx.now, isNew: true });
    }
    var flow = existing.filter(function (e) { return e.proto === 'icmp' && e.inLocal === pkt.src && e.outGlobal === pkt.dst; })[0];
    if (!flow) {
      var nextId = (state ? state.nextId : 1) + ctx.pending.filter(function (e) { return e.device === deviceId && e.proto; }).length;
      ctx.pending.push({ device: deviceId, proto: 'icmp', inLocal: pkt.src, inGlobal: global, outLocal: pkt.dst, outGlobal: pkt.dst, id: nextId, last: ctx.now, created: ctx.now, isNew: true });
    } else {
      ctx.pending.push({ device: deviceId, refresh: flow, isNew: false });
    }
    return { src: global };
  }

  // A packet arriving on an outside interface whose destination is an inside-global address: -> { dst } (maybe rewritten).
  function inbound(lab, deviceId, ingressIface, pkt, ctx) {
    var config = lab.devices[deviceId].running;
    var nat = config.nat;
    if (!nat || role(config, ingressIface) !== 'outside') return { dst: pkt.dst };
    var i;
    for (i = 0; i < nat.static.length; i++) if (nat.static[i].global === pkt.dst) return { dst: nat.static[i].local, viaStatic: nat.static[i] };
    var all = live(lab, deviceId, ctx).filter(function (e) { return e.inGlobal === pkt.dst && !e.refresh; });
    var hit = all.filter(function (e) { return e.proto && e.outGlobal === pkt.src; })[0] || all.filter(function (e) { return !e.proto; })[0];
    return hit ? { dst: hit.inLocal } : { dst: pkt.dst };
  }

  // Record what a plan created or used (called once the ping actually runs).
  function commit(lab, deviceId, ctx, count) {
    var rt = lab.devices[deviceId].runtime;
    var state = rt.nat || (rt.nat = { entries: [], nextId: 1, hits: 0, misses: 0, expired: 0, peak: 0, peakAt: 0 });
    var fresh = 0;
    ctx.pending.filter(function (e) { return e.device === deviceId; }).forEach(function (e) {
      if (e.refresh) { e.refresh.last = ctx.now; return; }
      state.entries.push({ proto: e.proto, inLocal: e.inLocal, inGlobal: e.inGlobal, outLocal: e.outLocal, outGlobal: e.outGlobal, id: e.id, created: e.created, last: e.last });
      if (e.proto) { state.nextId = Math.max(state.nextId, e.id + 1); fresh++; }
    });
    state.misses += fresh;
    state.hits += 2 * count - fresh;
    state.expired += state.entries.length - entries(lab, deviceId, ctx.now).length;
    state.entries = entries(lab, deviceId, ctx.now);
    if (state.entries.length > state.peak) { state.peak = state.entries.length; state.peakAt = ctx.now; }
  }

  return { outbound: outbound, inbound: inbound, commit: commit, entries: entries, ownedGlobals: ownedGlobals, poolAddresses: poolAddresses, role: role };
});
