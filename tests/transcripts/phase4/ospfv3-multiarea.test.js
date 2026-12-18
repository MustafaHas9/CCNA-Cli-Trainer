// tests/transcripts/phase4/ospfv3-multiarea.test.js - OSPFv3 with an area border router: OI routes, ABR line and area-matched adjacencies. [P4-31]
CT.define('tests/transcripts/phase4/ospfv3-multiarea.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(4000); return h.screen(role).split('#' + command).pop(); }

  // R1 -(area 1, 2001:db8:12::/64)- R2 -(area 0, 2001:db8:23::/64)- R3; loopbacks 2001:db8:N::1/128 in the area of the router.
  function lab(r1Area) {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    var head = 'ipv6 unicast-routing\nipv6 router ospf 1\nrouter-id ';
    config(h, 'R1', head + '1.1.1.1\nexit\ninterface g0/1\nipv6 address 2001:db8:12::1/64\nipv6 ospf 1 area ' + (r1Area || 1) + '\nno shutdown\ninterface loopback 1\nipv6 address 2001:db8:1::1/128\nipv6 ospf 1 area 1');
    config(h, 'R2', head + '2.2.2.2\nexit\ninterface g0/0\nipv6 address 2001:db8:12::2/64\nipv6 ospf 1 area 1\nno shutdown\ninterface g0/1\nipv6 address 2001:db8:23::2/64\nipv6 ospf 1 area 0\nno shutdown');
    config(h, 'R3', head + '3.3.3.3\nexit\ninterface g0/1\nipv6 address 2001:db8:23::3/64\nipv6 ospf 1 area 0\nno shutdown\ninterface loopback 1\nipv6 address 2001:db8:3::1/128\nipv6 ospf 1 area 0');
    h.advance(20000);
    return h;
  }

  return {
    suite: 'phase4-ospfv3-multiarea',
    env: 'any',
    cases: [
      { name: 'the ABR has both neighbors and says so', run: function (t) {
        var h = lab();
        var n = last(h, 'R2', 'show ipv6 ospf neighbor');
        t.ok(/1\.1\.1\.1\s+1\s+FULL/.test(n) && /3\.3\.3\.3\s+1\s+FULL/.test(n), n);
        t.ok(/It is an area border router/.test(last(h, 'R2', 'show ipv6 ospf')), 'ABR line');
        t.ok(!/It is an area border router/.test(last(h, 'R1', 'show ipv6 ospf')), 'R1 is not an ABR');
      } },
      { name: 'routers in other areas learn OI routes through the ABR', run: function (t) {
        var h = lab();
        var r = last(h, 'R3', 'show ipv6 route');
        t.ok(/OI\s+2001:DB8:1::1\/128 \[110\/\d+\]\s+via FE80::[0-9A-F:]+, GigabitEthernet0\/1/i.test(r), r);
        t.ok(/OI\s+2001:DB8:12::\/64 \[110\/2\]/i.test(r), r);
        var r1 = last(h, 'R1', 'show ipv6 route');
        t.ok(/OI\s+2001:DB8:3::1\/128 \[110\/3\]/i.test(r1) && /OI\s+2001:DB8:23::\/64 \[110\/2\]/i.test(r1), r1);
      } },
      { name: 'ping across the areas works', run: function (t) {
        var h = lab();
        last(h, 'R1', 'ping 2001:db8:3::1');
        var p = last(h, 'R1', 'ping 2001:db8:3::1');
        t.ok(/Success rate is (100|80) percent/.test(p), p);
      } },
      { name: 'an area mismatch on the shared link prevents the adjacency', run: function (t) {
        var h = lab(2);
        t.ok(!/FULL/.test(last(h, 'R1', 'show ipv6 ospf neighbor')), 'no neighbor in a different area');
        t.ok(!/2001:DB8:1::1\/128 \[110/.test(last(h, 'R3', 'show ipv6 route')), 'R1 loopback is not learned');
      } }
    ]
  };
});