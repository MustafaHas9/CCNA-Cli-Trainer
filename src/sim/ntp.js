// src/sim/ntp.js — NTP: which configured servers answer and whether a device's clock is synchronised. [P4-12]
CT.define('sim/ntp', ['sim/ping'], function (ping) {
  'use strict';

  var DEFAULT_MASTER_STRATUM = 8;

  // -> { synced, stratum, reference, assocs: [{ addr, reachable, stratum, device }] }  (stratum 16 = unsynchronised)
  function status(lab, derived, id, now, seen) {
    seen = (seen || []).concat([id]);
    var cfg = lab.devices[id].running;
    var assocs = (cfg.ntp.servers || []).map(function (addr) {
      var plan = ping.plan(lab, derived, id, addr, { now: now });
      var peer = plan.reachable && plan.target ? plan.target.device : null;
      var stratum = 16;
      if (peer && seen.indexOf(peer) === -1) {
        var theirs = status(lab, derived, peer, now, seen);
        if (theirs.synced) stratum = theirs.stratum;
      }
      return { addr: addr, reachable: !!peer, stratum: stratum, device: peer };
    });
    var best = null;
    assocs.forEach(function (a) { if (a.stratum < 16 && (!best || a.stratum < best.stratum)) best = a; });
    if (cfg.ntp.master !== null && cfg.ntp.master !== undefined) return { synced: true, stratum: cfg.ntp.master, reference: '127.127.1.1', assocs: assocs, master: true };
    if (best) return { synced: true, stratum: best.stratum + 1, reference: best.addr, assocs: assocs, best: best.addr };
    return { synced: false, stratum: 16, reference: null, assocs: assocs };
  }

  return { status: status, DEFAULT_MASTER_STRATUM: DEFAULT_MASTER_STRATUM };
});