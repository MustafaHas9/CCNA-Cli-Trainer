// src/util/hash.js — FNV-1a hash, mulberry32 PRNG, Cisco type-7 encode/decode, pseudo-MD5-crypt. [P1-03]
CT.define('util/hash', [], function () {
  'use strict';

  function fnv1a32(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- Cisco type 7 ("Vigenere") password obfuscation — the real, standard 53-char xlat table ----
  var XLAT = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';

  function type7Encode(plaintext, salt) {
    if (salt === undefined || salt === null) salt = fnv1a32(plaintext) % 16;
    var out = (salt < 10 ? '0' : '') + salt;
    for (var i = 0; i < plaintext.length; i++) {
      var x = XLAT.charCodeAt((salt + i) % XLAT.length);
      var enc = (plaintext.charCodeAt(i) ^ x) & 0xFF;
      var hex = enc.toString(16).toUpperCase();
      out += hex.length < 2 ? '0' + hex : hex;
    }
    return out;
  }

  function type7Decode(encoded) {
    var salt = parseInt(encoded.slice(0, 2), 10);
    var hex = encoded.slice(2);
    var out = '';
    for (var i = 0; i < hex.length; i += 2) {
      var byte = parseInt(hex.substr(i, 2), 16);
      var idx = (salt + i / 2) % XLAT.length;
      out += String.fromCharCode(byte ^ XLAT.charCodeAt(idx));
    }
    return out;
  }

  // ---- pseudo-MD5-crypt ($1$salt$digest) — deterministic, trainer-only, NOT real MD5 ----
  var CRYPT64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

  function toCrypt64(num, count) {
    var out = '';
    var h = num >>> 0;
    for (var i = 0; i < count; i++) {
      out += CRYPT64.charAt(h % 64);
      h = Math.floor(h / 64);
    }
    return out;
  }

  function computeDigest(salt, plaintext) {
    var digest = '';
    for (var r = 0; r < 4; r++) {
      var h = fnv1a32(salt + plaintext + String(r));
      digest += toCrypt64(h, r === 3 ? 4 : 6);
    }
    return digest;
  }

  function pseudoMd5Crypt(plaintext) {
    var salt = toCrypt64(fnv1a32(plaintext + '#salt'), 4);
    return '$1$' + salt + '$' + computeDigest(salt, plaintext);
  }

  function verifyMd5Crypt(plaintext, stored) {
    var m = /^\$1\$([./0-9A-Za-z]{4})\$([./0-9A-Za-z]{22})$/.exec(stored);
    if (!m) return false;
    return computeDigest(m[1], plaintext) === m[2];
  }

  return {
    fnv1a32: fnv1a32,
    mulberry32: mulberry32,
    type7Encode: type7Encode,
    type7Decode: type7Decode,
    pseudoMd5Crypt: pseudoMd5Crypt,
    verifyMd5Crypt: verifyMd5Crypt
  };
});
