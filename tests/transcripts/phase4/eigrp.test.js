// tests/transcripts/phase4/eigrp.test.js - EIGRP neighbours, composite metrics, passive interfaces, AS mismatch and show output. [P4-33]
CT.define('tests/transcripts/phase4/eigrp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(4000); return h.screen(role).split('#' + command).pop(); }

  // Triangle: R1-R2 10.0.12.0/30, R1-R3 10.0.13.0/30, R2-R3 10.0.23.0/30; loopback 0 is 192.168.N.1/24.
  function lab(asOf) {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface g0/1\nip address 10.0.12.1 255.255.255.252\nno shutdown\ninterface g0/2\nip address 10.0.13.1 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.1.1 255.255.255.0');
    config(h, 'R2', 'interface g0/0\nip address 10.0.12.2 255.255.255.252\nno shutdown\ninterface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.2.1 255.255.255.0');
    config(h, 'R3', 'interface g0/0\nip address 10.0.13.2 255.255.255.252\nno shutdown\ninterface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.3.1 255.255.255.0');
    [1, 2, 3].forEach(function (n) { config(h, 'R' + n, 'router eigrp ' + ((asOf && asOf[n]) || 100) + '\nnetwork 10.0.0.0 0.255.255.255\nnetwork 192.168.' + n + '.0 0.0.0.255'); });
    h.advance(20000);
    return h;
  }

  return {
    suite: 'phase4-eigrp',
    env: 'any',
    cases: [
      { name: 'neighbours form and the console announces them', run: function (t) {
        var h = lab();
        var n = last(h, 'R1', 'show ip eigrp neighbors');
        t.ok(/EIGRP-IPv4 Neighbors for AS\(100\)/.test(n) && /10\.0\.12\.2\s+Gi0\/1/.test(n) && /10\.0\.13\.2\s+Gi0\/2/.test(n), n);
        t.ok(/%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10\.0\.12\.2 \(GigabitEthernet0\/1\) is up: new adjacency/.test(h.screen('R1')), 'syslog');
      } },
      { name: 'routes are D with the classic composite metric and distance 90', run: function (t) {
        var h = lab();
        var r = last(h, 'R1', 'show ip route');
        t.ok(/D\s+192\.168\.2\.0\/24 \[90\/130816\] via 10\.0\.12\.2, \d\d:\d\d:\d\d, GigabitEthernet0\/1/.test(r), r);
        t.ok(/D\s+192\.168\.3\.0\/24 \[90\/130816\] via 10\.0\.13\.2/.test(r), r);
        t.ok(/D\s+10\.0\.23\.0\/30 \[90\/3072\]/.test(r) || /D\s+10\.0\.23\.0\/30 \[90\/\d+\]/.test(r), r);
        t.ok(/!+/.test(last(h, 'R1', 'ping 192.168.2.1')), 'reachable');
      } },
      { name: 'show ip eigrp topology lists connected and learned prefixes with FD and RD', run: function (t) {
        var h = lab();
        var s = last(h, 'R1', 'show ip eigrp topology');
        t.ok(/P 10\.0\.12\.0\/30, 1 successors, FD is 2816\s+via Connected, GigabitEthernet0\/1/.test(s), s);
        t.ok(/P 192\.168\.2\.0\/24, 1 successors, FD is 130816\s+via 10\.0\.12\.2 \(130816\/128256\), GigabitEthernet0\/1/.test(s), s);
      } },
      { name: 'bandwidth changes the best path', run: function (t) {
        var h = lab();
        config(h, 'R1', 'interface g0/1\nbandwidth 100');
        var r = last(h, 'R1', 'show ip route');
        t.ok(/D\s+192\.168\.2\.0\/24 \[90\/\d+\] via 10\.0\.13\.2/.test(r), r);
        t.ok(/BW 100 Kbit/.test(last(h, 'R1', 'show interfaces g0/1')), 'show interfaces uses the bandwidth');
      } },
      { name: 'a passive interface and an AS mismatch both stop adjacencies', run: function (t) {
        var h = lab();
        config(h, 'R1', 'router eigrp 100\npassive-interface g0/1');
        t.ok(!/10\.0\.12\.2/.test(last(h, 'R1', 'show ip eigrp neighbors')), 'passive: no neighbour');
        var h2 = lab({ 2: 200 });
        var n = last(h2, 'R1', 'show ip eigrp neighbors');
        t.ok(!/10\.0\.12\.2/.test(n) && /10\.0\.13\.2/.test(n), n);
      } },
      { name: 'show ip protocols and the running-config', run: function (t) {
        var h = lab();
        var p = last(h, 'R1', 'show ip protocols');
        t.ok(/Routing Protocol is "eigrp 100"/.test(p) && /Router-ID: 192\.168\.1\.1/.test(p) && /Automatic Summarization: disabled/.test(p) && /10\.0\.12\.2\s+90/.test(p), p);
        var c = last(h, 'R1', 'show running-config');
        t.ok(c.indexOf('router eigrp 100\n network 10.0.0.0 0.255.255.255\n network 192.168.1.0 0.0.0.255\n no auto-summary\n!') !== -1, c);
        config(h, 'R1', 'no router eigrp 100');
        t.ok(last(h, 'R1', 'show running-config').indexOf('router eigrp') === -1);
      } }
    ]
  };
});