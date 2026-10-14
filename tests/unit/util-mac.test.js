// tests/unit/util-mac.test.js — MAC address formatting tests. [P1-03]
CT.define('tests/unit/util-mac.test', ['util/mac'], function (mac) {
  'use strict';
  return {
    suite: 'util-mac',
    env: 'any',
    cases: [
      { name: 'formats 12 hex digits into H.H.H groups (lowercase default)', run: function (t) {
        t.equal(mac.format('00014317020a'), '0001.4317.020a');
      } },
      { name: 'formats uppercase when requested', run: function (t) {
        t.equal(mac.format('00014317020a', { upper: true }), '0001.4317.020A');
      } },
      { name: 'fromSeed is deterministic and varies with index', run: function (t) {
        var a = mac.fromSeed('0001.4317', 0);
        var b = mac.fromSeed('0001.4317', 1);
        t.ok(a !== b, 'different indexes should produce different MACs');
        t.equal(mac.fromSeed('0001.4317', 0), a, 'same seed+index is deterministic');
      } }
    ]
  };
});
