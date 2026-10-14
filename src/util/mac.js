// src/util/mac.js — MAC address formatting (Cisco H.H.H groups) and deterministic generation. [P1-03]
CT.define('util/mac', [], function () {
  'use strict';

  function clean12(hex) {
    var c = String(hex).replace(/[^0-9a-fA-F]/g, '');
    while (c.length < 12) c = '0' + c;
    return c.slice(-12);
  }

  function format(hex, opts) {
    opts = opts || {};
    var c = clean12(hex);
    c = opts.upper ? c.toUpperCase() : c.toLowerCase();
    return c.slice(0, 4) + '.' + c.slice(4, 8) + '.' + c.slice(8, 12);
  }

  // Deterministic per-port MAC for device profiles: fromSeed('0001.4317', 0) -> '0001.4317.0200'
  function fromSeed(seedPrefix, index) {
    var prefix = clean12(seedPrefix).slice(0, 8);
    var last = (0x0200 + (index >>> 0)).toString(16);
    while (last.length < 4) last = '0' + last;
    return format(prefix + last);
  }

  return { format: format, fromSeed: fromSeed };
});
