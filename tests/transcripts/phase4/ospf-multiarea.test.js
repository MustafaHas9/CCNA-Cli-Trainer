// tests/transcripts/phase4/ospf-multiarea.test.js — inter-area routes, ABR/ASBR, ranges and stub areas. [P4-17]
CT.define('tests/transcripts/phase4/ospf-multiarea.test', ['tests/lib/harness'], function (harness) {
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
    suite: 'phase4-ospf-multiarea',
    env: 'any',
    cases: [
      { name: 'routes cross the ABR as O IA with summed cost', run: function (t) {
        var h = lab();
        var r = last(h, 'R3', 'show ip route ospf');
        t.ok(/O IA\s+10\.1\.12\.0 \[110\/2\] via 10\.0\.13\.1/.test(r), r);
        t.ok(/O IA\s+172\.16\.2\.1 \[110\/3\] via 10\.0\.13\.1/.test(r), r);
        var s = last(h, 'R2', 'show ip route ospf');
        t.ok(/O IA\s+192\.168\.3\.1 \[110\/3\] via 10\.1\.12\.1/.test(s) && /O IA\s+10\.0\.13\.0 \[110\/2\]/.test(s), s);
        var p = last(h, 'R3', 'ping 172.16.2.1');
        t.ok(p.indexOf('Success rate is 100 percent') !== -1 || p.indexOf('Success rate is 80 percent') !== -1, p);
      } },
      { name: 'show ip ospf marks the ABR and counts areas', run: function (t) {
        var h = lab();
        var s = last(h, 'R1', 'show ip ospf');
        t.ok(s.indexOf('It is an area border router') !== -1 && s.indexOf('Number of areas in this router is 2. 2 normal 0 stub 0 nssa') !== -1, s);
        t.ok(s.indexOf('Area BACKBONE(0)') !== -1 && s.indexOf('    Area 1') !== -1, s);
        var m = last(h, 'R2', 'show ip ospf');
        t.ok(m.indexOf('area border router') === -1, m);
      } },
      { name: 'border-routers table lists the ABR', run: function (t) {
        var h = lab();
        var b = last(h, 'R3', 'show ip ospf border-routers');
        t.ok(/i 1\.1\.1\.1 \[1\] via 10\.0\.13\.1, GigabitEthernet0\/2?\w*.*ABR, Area 0/.test(b) || /i 1\.1\.1\.1 \[1\] via 10\.0\.13\.1, GigabitEthernet0\/0, ABR, Area 0/.test(b), b);
      } },
      { name: 'area range summarises the area prefixes', run: function (t) {
        var h = lab('area 1 range 172.16.0.0 255.255.0.0\n');
        var r = last(h, 'R3', 'show ip route ospf');
        t.ok(/O IA\s+172\.16\.0\.0(\/16)? \[110\/3\]/.test(r), r);
        t.ok(r.indexOf('172.16.2.1') === -1 && r.indexOf('172.16.3.1') === -1, r);
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf(' area 1 range 172.16.0.0 255.255.0.0') !== -1, c);
        var o = last(h, 'R1', 'show ip ospf');
        t.ok(o.indexOf('172.16.0.0/16 Active(1) Advertise') !== -1, o);
      } },
      { name: 'not-advertise hides the range members', run: function (t) {
        var h = lab('area 1 range 172.16.0.0 255.255.0.0 not-advertise\n');
        var r = last(h, 'R3', 'show ip route ospf');
        t.ok(r.indexOf('172.16.') === -1 && r.indexOf('10.1.12.0') !== -1, r);
      } },
      { name: 'a stub area gets a default instead of externals; summaries still arrive', run: function (t) {
        var h = lab('area 1 stub\n', 'area 1 stub\n', 'default-information originate always\n');
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(/O\*IA\s+0\.0\.0\.0\/0 \[110\/2\] via 10\.1\.12\.1/.test(r2), r2);
        t.ok(r2.indexOf('O*E2') === -1 && /O IA\s+192\.168\.3\.1 /.test(r2), r2);
        var r1 = last(h, 'R1', 'show ip route ospf');
        t.ok(/O\*E2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.0\.13\.3/.test(r1), r1);
      } },
      { name: 'totally stubby: only the default enters the area', run: function (t) {
        var h = lab('area 1 stub no-summary\n', 'area 1 stub\n');
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(/O\*IA\s+0\.0\.0\.0\/0/.test(r2) && r2.indexOf('192.168.3.1') === -1 && r2.indexOf('10.0.13.0') === -1, r2);
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf(' area 1 stub no-summary') !== -1, c);
      } },
      { name: 'without stub the external default is O*E2 across areas', run: function (t) {
        var h = lab('', '', 'default-information originate always\n');
        var r2 = last(h, 'R2', 'show ip route ospf');
        t.ok(/O\*E2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.1\.12\.1/.test(r2), r2);
        var s = last(h, 'R3', 'show ip ospf');
        t.ok(s.indexOf('autonomous system boundary router') !== -1, s);
        var b = last(h, 'R2', 'show ip ospf border-routers');
        t.ok(/3\.3\.3\.3 \[2\] via 10\.1\.12\.1/.test(b) && /ASBR/.test(b) && /1\.1\.1\.1 \[1\].*ABR/.test(b), b);
      } },
      { name: 'stub flag mismatch blocks the adjacency', run: function (t) {
        var h = lab('area 1 stub\n', '');
        var n = last(h, 'R1', 'show ip ospf neighbor');
        t.ok(n.indexOf('2.2.2.2') === -1 && n.indexOf('3.3.3.3') !== -1, n);
      } },
      { name: 'the backbone cannot be a stub and the range can be removed', run: function (t) {
        var h = lab('area 1 range 172.16.0.0 255.255.0.0\n');
        h.type('R1', 'conf t\nrouter ospf 1\narea 0 stub\n');
        t.ok(h.screen('R1').indexOf('%OSPF: Backbone can not be configured as stub area') !== -1, h.screen('R1'));
        h.type('R1', 'no area 1 range 172.16.0.0 255.255.0.0\nend\n');
        h.advance(2000);
        var r = last(h, 'R3', 'show ip route ospf');
        t.ok(r.indexOf('172.16.2.1') !== -1, r);
      } }
    ]
  };
});