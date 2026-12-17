// tests/transcripts/phase4/ospf-nssa.test.js — NSSA, totally NSSA, type 7 defaults and mismatched area types. [P4-22]
CT.define('tests/transcripts/phase4/ospf-nssa.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(4000);
    return h.screen(role).split('#' + command).pop();
  }

  // R2 (area 1) -- R1 (ABR) -- R3 (area 0). R2 owns 172.16.2.1/32 and 172.16.3.1/32; R3 owns 192.168.3.1/32.
  function lab(r1, r2, r3) {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'router ospf 1\nrouter-id 1.1.1.1\nnetwork 10.1.12.0 0.0.0.255 area 1\nnetwork 10.0.13.0 0.0.0.255 area 0\n' + (r1 || '') + 'exit\n' +
      'interface g0/1\nip address 10.1.12.1 255.255.255.0\nno shutdown\ninterface g0/2\nip address 10.0.13.1 255.255.255.0\nno shutdown');
    config(h, 'R2', 'router ospf 1\nrouter-id 2.2.2.2\nnetwork 10.1.12.0 0.0.0.255 area 1\nnetwork 172.16.0.0 0.0.255.255 area 1\n' + (r2 || '') + 'exit\n' +
      'interface g0/0\nip address 10.1.12.2 255.255.255.0\nno shutdown\ninterface loopback 1\nip address 172.16.2.1 255.255.255.255\ninterface loopback 2\nip address 172.16.3.1 255.255.255.255');
    config(h, 'R3', 'router ospf 1\nrouter-id 3.3.3.3\nnetwork 10.0.13.0 0.0.0.255 area 0\nnetwork 192.168.3.0 0.0.0.255 area 0\n' + (r3 || '') + 'exit\n' +
      'interface g0/0\nip address 10.0.13.3 255.255.255.0\nno shutdown\ninterface loopback 1\nip address 192.168.3.1 255.255.255.255');
    h.advance(30000);
    return h;
  }

  return {
    suite: 'phase4-ospf-nssa',
    env: 'any',
    cases: [
      { name: 'an ASBR inside an NSSA gives N2 inside and E2 elsewhere', run: function (t) {
        var h = lab('area 1 nssa\n', 'area 1 nssa\ndefault-information originate always\n', '');
        var r1 = last(h, 'R1', 'show ip route ospf');
        t.ok(/O\*N2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.1\.12\.2/.test(r1), r1);
        var r3 = last(h, 'R3', 'show ip route ospf');
        t.ok(/O\*E2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.0\.13\.1/.test(r3), r3);
        t.ok(/O IA\s+10\.1\.12\.0 /.test(r3), r3);
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(/O IA\s+192\.168\.3\.1 /.test(r2) && r2.indexOf('O*N2') === -1, r2);
      } },
      { name: 'the NSSA ABR can originate a type 7 default', run: function (t) {
        var h = lab('area 1 nssa default-information-originate\n', 'area 1 nssa\n', '');
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(/O\*N2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.1\.12\.1/.test(r2), r2);
        t.ok(/O IA\s+192\.168\.3\.1 /.test(r2), r2);
      } },
      { name: 'plain NSSA has no default; no-summary adds an inter-area default and drops the summaries', run: function (t) {
        var h = lab('area 1 nssa\n', 'area 1 nssa\n', '');
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(r2.indexOf('0.0.0.0/0') === -1 && /O IA\s+192\.168\.3\.1 /.test(r2), r2);
        config(h, 'R1', 'router ospf 1\narea 1 nssa no-summary');
        h.advance(5000);
        var s = last(h, 'R2', 'show ip route ospf');
        t.ok(/O\*IA\s+0\.0\.0\.0\/0 \[110\/2\] via 10\.1\.12\.1/.test(s) && s.indexOf('192.168.3.1') === -1, s);
      } },
      { name: 'stub and NSSA do not form an adjacency', run: function (t) {
        var h = lab('area 1 nssa\n', 'area 1 stub\n', '');
        var n = last(h, 'R1', 'show ip ospf neighbor');
        t.ok(n.indexOf('2.2.2.2') === -1, n);
        config(h, 'R2', 'router ospf 1\nno area 1 stub\narea 1 nssa');
        h.advance(40000);
        var n2 = last(h, 'R1', 'show ip ospf neighbor');
        t.ok(n2.indexOf('2.2.2.2') !== -1, n2);
      } },
      { name: 'show ip ospf and the running-config describe the NSSA', run: function (t) {
        var h = lab('area 1 nssa default-information-originate no-summary\n', 'area 1 nssa no-summary default-information-originate\n', '');
        var s = last(h, 'R1', 'show ip ospf');
        t.ok(s.indexOf('Number of areas in this router is 2. 1 normal 0 stub 1 nssa') !== -1, s);
        t.ok(s.indexOf('It is a NSSA area, no summary LSA in this area') !== -1 && s.indexOf('Perform type-7/type-5 LSA translation') !== -1, s);
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf(' area 1 nssa default-information-originate no-summary') !== -1, c);
        var bad = last(h, 'R1', 'conf t\nrouter ospf 1\narea 0 nssa');
        t.ok(bad.indexOf('Backbone can not be configured as NSSA area') !== -1, bad);
        config(h, 'R1', 'router ospf 1\nno area 1 nssa');
        t.ok(last(h, 'R1', 'show running-config').indexOf(' nssa') === -1, 'nssa removed');
      } }
    ]
  };
});