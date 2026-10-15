// src/sim/link-state.js — pure speed/duplex negotiation for one cable between two ports (ARCH §9.2). [P2-03]
CT.define('sim/link-state', [], function () {
  'use strict';

  // End: { admin:'up'|'down', booting:boolean, speed:'auto'|10|100|1000, duplex:'auto'|'full'|'half', caps:[speeds] }
  // -> { up:false } or { up:true, a:Oper, b:Oper, mismatch:boolean } where
  //    Oper = { speed, duplex, speedAuto, duplexAuto } (the "a-" markers on a switch).

  // An end negotiates unless both speed and duplex are forced.
  function autoneg(end) { return end.speed === 'auto' || end.duplex === 'auto'; }

  function intersect(a, b) { return a.filter(function (s) { return b.indexOf(s) !== -1; }); }

  function negotiateSpeed(a, b) {
    var fixed = [a.speed, b.speed].filter(function (s) { return s !== 'auto'; });
    if (fixed.length === 2 && fixed[0] !== fixed[1]) return null;
    if (fixed.length) {
      return a.caps.indexOf(fixed[0]) !== -1 && b.caps.indexOf(fixed[0]) !== -1 ? fixed[0] : null;
    }
    var common = intersect(a.caps, b.caps);
    return common.length ? Math.max.apply(null, common) : null;
  }

  // A forced duplex stays as configured. An auto end negotiates; if the peer is not negotiating it falls
  // back to half at 10/100 and full at 1000 (JITL Day 9). 1000 Mb/s is always full.
  function duplexFor(end, other, speed) {
    if (speed === 1000) return 'full';
    if (end.duplex !== 'auto') return end.duplex;
    if (autoneg(other)) return other.duplex === 'half' ? 'half' : 'full';
    return 'half';
  }

  function oper(end, speed, duplex) {
    return { speed: speed, duplex: duplex, speedAuto: end.speed === 'auto', duplexAuto: end.duplex === 'auto' };
  }

  function resolve(a, b) {
    if (a.admin === 'down' || b.admin === 'down' || a.booting || b.booting) return { up: false };
    var speed = negotiateSpeed(a, b);
    if (speed === null) return { up: false };
    var duplexA = duplexFor(a, b, speed);
    var duplexB = duplexFor(b, a, speed);
    return {
      up: true,
      a: oper(a, speed, duplexA),
      b: oper(b, speed, duplexB),
      mismatch: duplexA !== duplexB
    };
  }

  return { resolve: resolve, autoneg: autoneg };
});
