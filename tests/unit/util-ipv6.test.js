// tests/unit/util-ipv6.test.js — IPv6 helper tests. [P4-15]
CT.define('tests/unit/util-ipv6.test', ['util/ipv6'], function (v6) {
  'use strict';
  function fmt(s) { return v6.format(v6.parse(s)); }
  return {
    suite: 'util-ipv6',
    env: 'any',
    cases: [
      { name: 'parses and compresses like IOS (upper case, longest zero run)', run: function (t) {
        t.equal(fmt('2001:0db8:0000:0000:0000:0000:0000:0001'), '2001:DB8::1');
        t.equal(fmt('2001:db8:0:0:1:0:0:1'), '2001:DB8::1:0:0:1');
        t.equal(fmt('0:0:0:0:0:0:0:0'), '::');
        t.equal(fmt('::1'), '::1');
        t.equal(fmt('fe80::1'), 'FE80::1');
        t.equal(fmt('2001:db8:0:1:1:1:1:1'), '2001:DB8:0:1:1:1:1:1');
      } },
      { name: 'rejects malformed addresses', run: function (t) {
        ['2001:db8', '1::2::3', '12345::1', 'g::1', '1:2:3:4:5:6:7:8:9', ':::'].forEach(function (s) { t.equal(v6.parse(s), null, s); });
      } },
      { name: 'prefixes and networks', run: function (t) {
        var p = v6.parsePrefix('2001:db8:1:2::5/64');
        t.equal(p.len, 64);
        t.equal(v6.format(v6.network(p.addr, 64)), '2001:DB8:1:2::');
        t.equal(v6.parsePrefix('2001:db8::/129'), null);
        t.ok(v6.sameNetwork(v6.parse('2001:db8:1::1'), v6.parse('2001:db8:1::ffff'), 64));
        t.ok(!v6.sameNetwork(v6.parse('2001:db8:1::1'), v6.parse('2001:db8:2::1'), 64));
        t.equal(v6.format(v6.network(v6.parse('2001:db8:ffff::1'), 33)), '2001:DB8:8000::');
      } },
      { name: 'EUI-64 and link-local from a MAC', run: function (t) {
        t.equal(v6.format(v6.linkLocalFrom('00d0.9712.3401')), 'FE80::2D0:97FF:FE12:3401');
        t.equal(v6.format(v6.withIdentifier(v6.parse('2001:db8:1::'), v6.eui64('0001.4d2a.0a11'))), '2001:DB8:1:0:201:4DFF:FE2A:A11');
        t.ok(v6.isLinkLocal(v6.parse('fe80::1')) && !v6.isLinkLocal(v6.parse('2001::1')) && v6.isMulticast(v6.parse('ff02::1')));
        t.equal(v6.format(v6.solicitedNode(v6.parse('2001:db8::2d0:97ff:fe12:3401'))), 'FF02::1:FF12:3401');
      } }
    ]
  };
});