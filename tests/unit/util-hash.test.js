// tests/unit/util-hash.test.js — fnv1a32, type-7, pseudo-MD5-crypt tests. [P1-03]
CT.define('tests/unit/util-hash.test', ['util/hash'], function (hash) {
  'use strict';
  return {
    suite: 'util-hash',
    env: 'any',
    cases: [
      { name: 'fnv1a32 of "cisco"', run: function (t) { t.equal(hash.fnv1a32('cisco').toString(16), '9151aa80'); } },
      { name: 'type7Encode with an explicit salt', run: function (t) { t.equal(hash.type7Encode('cisco', 8), '0822455D0A16'); } },
      { name: 'type7Encode with the default (derived) salt', run: function (t) { t.equal(hash.type7Encode('cisco'), '00071A150754'); } },
      { name: 'type7Decode inverts type7Encode', run: function (t) { t.equal(hash.type7Decode('0822455D0A16'), 'cisco'); } },
      { name: 'type7 round-trips an arbitrary password', run: function (t) {
        var enc = hash.type7Encode('MySecret1');
        t.equal(hash.type7Decode(enc), 'MySecret1');
      } },
      { name: 'pseudoMd5Crypt has the right shape and is deterministic', run: function (t) {
        var h1 = hash.pseudoMd5Crypt('Cisco123');
        var h2 = hash.pseudoMd5Crypt('Cisco123');
        t.match(h1, /^\$1\$[./0-9A-Za-z]{4}\$[./0-9A-Za-z]{22}$/);
        t.equal(h1, h2);
      } },
      { name: 'verifyMd5Crypt accepts the right password and rejects a wrong one', run: function (t) {
        var h = hash.pseudoMd5Crypt('Cisco123');
        t.equal(hash.verifyMd5Crypt('Cisco123', h), true);
        t.equal(hash.verifyMd5Crypt('wrong', h), false);
      } },
      { name: 'mulberry32 is deterministic for a given seed', run: function (t) {
        var r1 = hash.mulberry32(42);
        var r2 = hash.mulberry32(42);
        t.equal(r1(), r2());
        t.equal(r1(), r2());
      } }
    ]
  };
});
