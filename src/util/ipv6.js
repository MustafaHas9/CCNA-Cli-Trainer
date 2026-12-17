// src/util/ipv6.js — IPv6 address parsing, IOS-style formatting, prefixes, EUI-64 and link-local derivation. [P4-15]
CT.define('util/ipv6', [], function () {
  'use strict';

  // An address is an array of eight 16-bit numbers.
  function parse(text) {
    if (typeof text !== 'string' || !/^[0-9a-fA-F:]+$/.test(text) || text.indexOf(':::') !== -1) return null;
    var halves = text.split('::');
    if (halves.length > 2) return null;
    function groups(s) { return s === '' ? [] : s.split(':'); }
    var head = groups(halves[0]);
    var tail = halves.length === 2 ? groups(halves[1]) : [];
    var all = head.concat(tail);
    if (all.some(function (g) { return !/^[0-9a-fA-F]{1,4}$/.test(g); })) return null;
    var fill = 8 - all.length;
    if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
    var out = head.map(function (g) { return parseInt(g, 16); });
    for (var i = 0; i < fill && halves.length === 2; i++) out.push(0);
    return out.concat(tail.map(function (g) { return parseInt(g, 16); }));
  }

  // IOS prints upper-case hex, drops leading zeros and compresses the longest run (two or more) of zero groups.
  function format(a) {
    var best = -1, bestLen = 0, cur = -1, curLen = 0, i;
    for (i = 0; i < 8; i++) {
      if (a[i] === 0) { if (cur === -1) { cur = i; curLen = 0; } curLen++; if (curLen > bestLen) { best = cur; bestLen = curLen; } } else { cur = -1; curLen = 0; }
    }
    function hex(n) { return n.toString(16).toUpperCase(); }
    if (bestLen < 2) return a.map(hex).join(':');
    var left = a.slice(0, best).map(hex).join(':');
    var right = a.slice(best + bestLen).map(hex).join(':');
    return left + '::' + right;
  }

  // "2001:DB8::/64" -> { addr, len } or null
  function parsePrefix(text) {
    var m = /^([0-9a-fA-F:]+)\/(\d{1,3})$/.exec(text);
    if (!m) return null;
    var addr = parse(m[1]);
    var len = Number(m[2]);
    return addr && len <= 128 ? { addr: addr, len: len } : null;
  }

  function network(a, len) {
    return a.map(function (g, i) {
      var bits = Math.max(0, Math.min(16, len - i * 16));
      if (bits === 16) return g;
      if (bits === 0) return 0;
      return g & (0xFFFF << (16 - bits)) & 0xFFFF;
    });
  }

  function equal(a, b) { return a.every(function (g, i) { return g === b[i]; }); }
  function sameNetwork(a, b, len) { return equal(network(a, len), network(b, len)); }

  // The interface identifier a MAC (dotted "aabb.ccdd.eeff") yields: flip the universal/local bit, insert FFFE.
  function eui64(mac) {
    var hex = mac.replace(/\./g, '');
    var b = [];
    for (var i = 0; i < 12; i += 2) b.push(parseInt(hex.substr(i, 2), 16));
    b[0] ^= 0x02;
    return [(b[0] << 8) | b[1], (b[2] << 8) | 0xFF, 0xFE00 | b[3], (b[4] << 8) | b[5]];
  }

  function withIdentifier(prefix, id) { return prefix.slice(0, 4).concat(id); }
  function linkLocalFrom(mac) { return withIdentifier([0xFE80, 0, 0, 0], eui64(mac)); }
  function isLinkLocal(a) { return (a[0] & 0xFFC0) === 0xFE80; }
  function isMulticast(a) { return (a[0] & 0xFF00) === 0xFF00; }

  // FF02::1:FFxx:xxxx, the solicited-node group of an address
  function solicitedNode(a) { return [0xFF02, 0, 0, 0, 0, 1, 0xFF00 | (a[6] & 0xFF), a[7]]; }

  return { parse: parse, format: format, parsePrefix: parsePrefix, network: network, equal: equal, sameNetwork: sameNetwork, eui64: eui64, withIdentifier: withIdentifier, linkLocalFrom: linkLocalFrom, isLinkLocal: isLinkLocal, isMulticast: isMulticast, solicitedNode: solicitedNode };
});