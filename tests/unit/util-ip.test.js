// tests/unit/util-ip.test.js — IPv4 helper tests. [P1-03]
CT.define('tests/unit/util-ip.test', ['util/ip'], function (ip) {
  'use strict';
  return {
    suite: 'util-ip',
    env: 'any',
    cases: [
      { name: 'parses a dotted quad', run: function (t) { t.equal(ip.parse('192.168.1.1'), 3232235777); } },
      { name: 'rejects an out-of-range octet', run: function (t) { t.equal(ip.parse('256.1.1.1'), null); } },
      { name: 'rejects garbage', run: function (t) { t.equal(ip.parse('not.an.ip.addr'), null); } },
      { name: 'formats an integer back to dotted quad', run: function (t) { t.equal(ip.format(3232235777), '192.168.1.1'); } },
      { name: 'recognizes a valid contiguous mask', run: function (t) { t.equal(ip.isValidMask('255.255.255.0'), true); } },
      { name: 'rejects a non-contiguous mask', run: function (t) { t.equal(ip.isValidMask('255.0.255.0'), false); } },
      { name: 'maskToPrefix', run: function (t) { t.equal(ip.maskToPrefix('255.255.255.0'), 24); } },
      { name: 'prefixToMask', run: function (t) { t.equal(ip.prefixToMask(8), '255.0.0.0'); } },
      { name: 'prefixToMask(0) and (32)', run: function (t) {
        t.equal(ip.prefixToMask(0), '0.0.0.0');
        t.equal(ip.prefixToMask(32), '255.255.255.255');
      } },
      { name: 'network address', run: function (t) { t.equal(ip.network('192.168.1.77', '255.255.255.0'), '192.168.1.0'); } },
      { name: 'classifyHost network/broadcast/host', run: function (t) {
        t.equal(ip.classifyHost('192.168.1.0', '255.255.255.0'), 'network');
        t.equal(ip.classifyHost('192.168.1.255', '255.255.255.0'), 'broadcast');
        t.equal(ip.classifyHost('192.168.1.5', '255.255.255.0'), 'host');
      } },
      { name: 'maskHex', run: function (t) { t.equal(ip.maskHex('255.0.255.0'), '0xFF00FF00'); } },
      { name: 'sameSubnet true within range', run: function (t) { t.equal(ip.sameSubnet('10.0.0.1', '10.0.0.200', '255.255.255.0'), true); } },
      { name: 'sameSubnet false across subnets', run: function (t) { t.equal(ip.sameSubnet('10.0.0.1', '10.0.1.1', '255.255.255.0'), false); } }
    ]
  };
});
