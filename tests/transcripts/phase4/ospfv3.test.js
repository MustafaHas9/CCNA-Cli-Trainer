// tests/transcripts/phase4/ospfv3.test.js — OSPFv3 adjacencies, DR election, routes, passive interfaces and show output. [P4-16]
CT.define('tests/transcripts/phase4/ospfv3.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(4000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1, R2, R3 on SW1 share 2001:DB8:123::/64; each has a loopback (2001:DB8:N::1/64) and router IDs 1.1.1.1, 2.2.2.2, 3.3.3.3.
  function node(n, extra) {
    return 'ipv6 unicast-routing\nipv6 router ospf 1\nrouter-id ' + n + '.' + n + '.' + n + '.' + n + '\n' + (extra || '') + 'exit\n' +
      'interface g0/0\nipv6 address 2001:db8:123::' + n + '/64\nipv6 ospf 1 area 0\nno shutdown\n' +
      'interface loopback 1\nipv6 address 2001:db8:' + n + '::1/128\nipv6 ospf 1 area 0\n';
  }

  function lab(extra) {
    var h = harness.create({ preset: 'ospf-lan' });
    ['R1', 'R2', 'R3', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    [1, 2, 3].forEach(function (n) { config(h, 'R' + n, node(n, extra && extra[n])); });
    h.advance(20000);
    return h;
  }

  return {
    suite: 'phase4-ospfv3',
    env: 'any',
    cases: [
      { name: 'neighbors form FULL with DR/BDR/DROTHER roles', run: function (t) {
        var h = lab();
        var n = last(h, 'R1', 'show ipv6 ospf neighbor');
        t.ok(/2\.2\.2\.2\s+1\s+FULL\/\s*BDR\s+\d\d:\d\d:\d\d\s+\d+\s+GigabitEthernet0\/0/.test(n), n);
        t.ok(/3\.3\.3\.3\s+1\s+FULL\/DR\s/.test(n), n);
        var m = last(h, 'R2', 'show ipv6 ospf neighbor');
        t.ok(/1\.1\.1\.1\s+1\s+FULL\/DROTHER/.test(m), m);
      } },
      { name: 'routes to loopbacks are installed as O with link-local next hop', run: function (t) {
        var h = lab();
        var r = last(h, 'R1', 'show ipv6 route');
        t.ok(/O\s+2001:DB8:2::1\/128 \[110\/2]\s+via FE80::[0-9A-F:]+, GigabitEthernet0\/0/.test(r), r);
        t.ok(/O\s+2001:DB8:3::1\/128 \[110\/2\]/.test(r), r);
        var p = last(h, 'R1', 'ping 2001:db8:3::1');
        t.ok(p.indexOf('Success rate is 100 percent') !== -1 || p.indexOf('Success rate is 80 percent') !== -1, p);
      } },
      { name: 'syslog announces the adjacency', run: function (t) {
        var h = lab();
        t.ok(/%OSPFv3-5-ADJCHG: Process 1, Nbr 3\.3\.3\.3 on GigabitEthernet0\/0 from LOADING to FULL, Loading Done/.test(h.screen('R1')), h.screen('R1'));
      } },
      { name: 'priority decides the DR', run: function (t) {
        var h = lab();
        config(h, 'R1', 'interface g0/0\nipv6 ospf priority 200');
        h.advance(5000);
        var b = last(h, 'R1', 'show ipv6 ospf interface brief');
        t.ok(/Gi0\/0\s+1\s+0\s+\d+\s+1\s+(DR|BDR)/.test(b), b);
      } },
      { name: 'show ipv6 ospf interface prints the DR details', run: function (t) {
        var h = lab();
        var d = last(h, 'R3', 'show ipv6 ospf interface g0/0');
        t.ok(d.indexOf('GigabitEthernet0/0 is up, line protocol is up') !== -1 && d.indexOf('Link Local Address FE80::') !== -1, d);
        t.ok(d.indexOf('Area 0, Process ID 1, Instance ID 0, Router ID 3.3.3.3') !== -1 && d.indexOf('State DR, Priority 1') !== -1, d);
        t.ok(d.indexOf('Neighbor Count is 2, Adjacent neighbor count is 2') !== -1, d);
      } },
      { name: 'hello interval mismatch prevents the adjacency', run: function (t) {
        var h = lab();
        config(h, 'R2', 'interface g0/0\nipv6 ospf hello-interval 5');
        h.advance(5000);
        var n = last(h, 'R2', 'show ipv6 ospf neighbor');
        t.ok(n.indexOf('1.1.1.1') === -1 && n.indexOf('3.3.3.3') === -1, n);
      } },
      { name: 'passive interface keeps the prefix but forms no adjacency', run: function (t) {
        var h = lab({ 2: 'passive-interface g0/0\n' });
        var n = last(h, 'R2', 'show ipv6 ospf neighbor');
        t.ok(n.indexOf('1.1.1.1') === -1, n);
        var r = last(h, 'R1', 'show ipv6 route');
        t.ok(r.indexOf('2001:DB8:2::1/128') === -1, r);
      } },
      { name: 'running-config shows the process and interface commands', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ipv6 router ospf 1\ndefault-information originate always\nauto-cost reference-bandwidth 1000\ninterface g0/0\nipv6 ospf cost 5');
        var r = last(h, 'R1', 'show running-config');
        t.ok(r.indexOf('ipv6 router ospf 1\n router-id 1.1.1.1') !== -1, r);
        t.ok(r.indexOf(' auto-cost reference-bandwidth 1000') !== -1 && r.indexOf(' default-information originate always') !== -1, r);
        t.ok(r.indexOf(' ipv6 ospf 1 area 0') !== -1 && r.indexOf(' ipv6 ospf cost 5') !== -1, r);
      } },
      { name: 'default-information originate always injects OE2 ::/0', run: function (t) {
        var h = lab({ 3: 'default-information originate always\n' });
        var r = last(h, 'R1', 'show ipv6 route');
        t.ok(/OE2\s+::\/0 \[110\/1\]/.test(r), r);
      } },
      { name: 'show ipv6 protocols and show ipv6 ospf', run: function (t) {
        var h = lab();
        var p = last(h, 'R1', 'show ipv6 protocols');
        t.ok(p.indexOf('IPv6 Routing Protocol is "ospf 1"') !== -1 && p.indexOf('Router ID 1.1.1.1') !== -1 && p.indexOf('GigabitEthernet0/0') !== -1, p);
        var s = last(h, 'R1', 'show ipv6 ospf');
        t.ok(s.indexOf('Routing Process "ospfv3 1" with ID 1.1.1.1') !== -1, s);
      } },
      { name: 'router-id warning when no IPv4 address exists', run: function (t) {
        var h = harness.create({ preset: 'ospf-lan' });
        h.open('R1'); h.type('R1', 'enable\nconf t\nipv6 unicast-routing\ninterface g0/0\nipv6 address 2001:db8::1/64\nipv6 ospf 1 area 0\n');
        t.ok(h.screen('R1').indexOf('%OSPFv3-4-NORTRID: Process 1 could not pick a router-id, please configure manually') !== -1, h.screen('R1'));
      } },
      { name: 'config-rtr prompt and exit', run: function (t) {
        var h = harness.create({ preset: 'ospf-lan' });
        h.open('R1'); h.type('R1', 'enable\nconf t\nipv6 router ospf 7\n');
        t.ok(h.screen('R1').indexOf('Router(config-rtr)#') !== -1, h.screen('R1'));
        h.type('R1', 'end\n');
      } }
    ]
  };
});