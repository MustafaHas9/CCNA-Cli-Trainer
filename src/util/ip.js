// src/util/ip.js — IPv4 parsing, formatting and subnet-math helpers. [P1-03]
CT.define('util/ip', [], function () {
  'use strict';

  function parse(str) {
    if (typeof str !== 'string') return null;
    var parts = str.split('.');
    if (parts.length !== 4) return null;
    var value = 0;
    for (var i = 0; i < 4; i++) {
      if (!/^\d{1,3}$/.test(parts[i])) return null;
      var n = parseInt(parts[i], 10);
      if (n < 0 || n > 255) return null;
      value = (value * 256) + n;
    }
    return value >>> 0;
  }

  function format(value) {
    value = value >>> 0;
    return [
      (value >>> 24) & 0xFF,
      (value >>> 16) & 0xFF,
      (value >>> 8) & 0xFF,
      value & 0xFF
    ].join('.');
  }

  function isValidMask(str) {
    var v = parse(str);
    if (v === null) return false;
    var inverted = (~v) >>> 0;
    // A valid mask's inverted form is a run of 1s starting at bit 0, i.e. (2^k - 1) for some k in [0,32].
    return (inverted & (inverted + 1)) === 0;
  }

  function maskToPrefix(str) {
    var v = parse(str);
    if (v === null) return null;
    var count = 0;
    for (var i = 31; i >= 0; i--) {
      if ((v >>> i) & 1) count++;
      else break;
    }
    return count;
  }

  function prefixToMask(prefix) {
    if (prefix <= 0) return '0.0.0.0';
    if (prefix >= 32) return '255.255.255.255';
    var v = (0xFFFFFFFF << (32 - prefix)) >>> 0;
    return format(v);
  }

  function maskHex(str) {
    var v = parse(str);
    if (v === null) return null;
    var hex = (v >>> 0).toString(16).toUpperCase();
    while (hex.length < 8) hex = '0' + hex;
    return '0x' + hex;
  }

  function network(ip, mask) {
    var ipv = parse(ip);
    var mv = parse(mask);
    if (ipv === null || mv === null) return null;
    return format((ipv & mv) >>> 0);
  }

  function broadcast(ip, mask) {
    var ipv = parse(ip);
    var mv = parse(mask);
    if (ipv === null || mv === null) return null;
    var wildcard = (~mv) >>> 0;
    return format(((ipv & mv) | wildcard) >>> 0);
  }

  function classifyHost(ip, mask) {
    var net = network(ip, mask);
    var bcast = broadcast(ip, mask);
    if (ip === net) return 'network';
    if (ip === bcast) return 'broadcast';
    return 'host';
  }

  function sameSubnet(ipA, ipB, mask) {
    return network(ipA, mask) === network(ipB, mask);
  }

  return {
    parse: parse,
    format: format,
    isValidMask: isValidMask,
    maskToPrefix: maskToPrefix,
    prefixToMask: prefixToMask,
    maskHex: maskHex,
    network: network,
    broadcast: broadcast,
    classifyHost: classifyHost,
    sameSubnet: sameSubnet
  };
});
