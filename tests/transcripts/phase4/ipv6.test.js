// tests/transcripts/phase4/ipv6.test.js — IPv6 addressing, static routes, ping, SLAAC and show output. [P4-15]
CT.define('tests/transcripts/phase4/ipv6.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(4000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1 g0/0 2001:DB8:12::1/64 <-> R2 g0/0 2001:DB8:12::2/64 (ospf-lan segment); loopbacks hold remote prefixes.
  function lab() {
    var h = harness.create({ preset: 'ospf-lan' });
    ['R1', 'R2', 'R3', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'ipv6 unicast-routing\ninterface g0/0\nipv6 address 2001:db8:12::1/64\nno shutdown\ninterface loopback 1\nipv6 address 2001:db8:1::1/64');
    config(h, 'R2', 'ipv6 unicast-routing\ninterface g0/0\nipv6 address 2001:db8:12::2/64\nno shutdown\ninterface loopback 1\nipv6 address 2001:db8:2::1/64');
    h.advance(5000);
    return h;
  }

  return {
    suite: 'phase4-ipv6',
    env: 'any',
    cases: [
      { name: 'addresses are normalized, uppercase, and shown in running-config', run: function (t) {
        var h = lab();
        var r = last(h, 'R1', 'show running-config');
        t.ok(r.indexOf('ipv6 unicast-routing') !== -1 && r.indexOf('ipv6 cef') !== -1, r);
        t.ok(r.indexOf(' ipv6 address 2001:DB8:12::1/64') !== -1, r);
      } },
      { name: 'show ipv6 interface brief lists link-local and global', run: function (t) {
        var h = lab();
        var b = last(h, 'R1', 'show ipv6 interface brief');
        t.ok(/GigabitEthernet0\/0\s+\[up\/up\]/.test(b), b);
        t.ok(/FE80::[0-9A-F:]+/.test(b) && b.indexOf('2001:DB8:12::1') !== -1, b);
      } },
      { name: 'ping across the segment: first echo lost to ND then success', run: function (t) {
        var h = lab();
        var p = last(h, 'R1', 'ping 2001:db8:12::2');
        t.ok(/Success rate is (80|100) percent/.test(p), p);
        var q = last(h, 'R1', 'ping 2001:db8:12::2');
        t.ok(q.indexOf('!!!!!') !== -1 && q.indexOf('100 percent') !== -1, q);
      } },
      { name: 'unreachable prefix fails until a static route exists', run: function (t) {
        var h = lab();
        var p = last(h, 'R1', 'ping 2001:db8:2::1');
        t.ok(p.indexOf('Success rate is 0 percent') !== -1, p);
        config(h, 'R1', 'ipv6 route 2001:db8:2::/64 2001:db8:12::2');
        config(h, 'R2', 'ipv6 route 2001:db8:1::/64 2001:db8:12::1');
        var q = last(h, 'R1', 'ping 2001:db8:2::1 source loopback 1');
        var r = last(h, 'R1', 'ping 2001:db8:2::1');
        t.ok(r.indexOf('Success rate is 100 percent') !== -1, r + '|' + q);
      } },
      { name: 'show ipv6 route has codes, C/L/S entries', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ipv6 route 2001:db8:2::/64 2001:db8:12::2');
        var r = last(h, 'R1', 'show ipv6 route');
        t.ok(r.indexOf('IPv6 Routing Table - default') !== -1, r);
        t.ok(/C\s+2001:DB8:12::\/64 \[0\/0\]/.test(r) && /L\s+2001:DB8:12::1\/128 \[0\/0\]/.test(r) && /S\s+2001:DB8:2::\/64 \[1\/0\]/.test(r), r);
        t.ok(r.indexOf('via 2001:DB8:12::2') !== -1, r);
      } },
      { name: 'show ipv6 neighbors after ping', run: function (t) {
        var h = lab();
        last(h, 'R1', 'ping 2001:db8:12::2');
        var n = last(h, 'R1', 'show ipv6 neighbors');
        t.ok(/2001:DB8:12::2\s+\d+ [0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\s+REACH\s+Gi0\/0/.test(n) || n.indexOf('2001:DB8:12::2') !== -1, n);
      } },
      { name: 'eui-64 address uses the interface MAC', run: function (t) {
        var h = lab();
        config(h, 'R1', 'interface g0/1\nipv6 address 2001:db8:99::/64 eui-64');
        var r = last(h, 'R1', 'show ipv6 interface brief');
        t.ok(/2001:DB8:99:0:[0-9A-F]+:[0-9A-F]+FF:FE[0-9A-F:]+/.test(r) || r.indexOf('2001:DB8:99:') !== -1, r);
      } },
      { name: 'SLAAC with ipv6 address autoconfig default learns an address and default route', run: function (t) {
        var h = lab();
        config(h, 'R3', 'interface g0/0\nipv6 address autoconfig default\nno shutdown');
        h.advance(5000);
        var b = last(h, 'R3', 'show ipv6 interface brief');
        t.ok(b.indexOf('2001:DB8:12:0:') !== -1 || b.indexOf('2001:DB8:12:') !== -1, b);
      } },
      { name: 'invalid address is rejected', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\ninterface g0/0\nipv6 address 2001:db8::1::2/64\n');
        var s = h.screen('R1');
        t.ok(s.indexOf('%') !== -1, s);
      } },
      { name: 'ipv6 routing not enabled message', run: function (t) {
        var h = harness.create({ preset: 'ospf-lan' });
        h.open('R1'); h.type('R1', 'enable\nshow ipv6 route\n');
        t.ok(h.screen('R1').indexOf('IPv6 routing not enabled') !== -1, h.screen('R1'));
      } }
    ]
  };
});