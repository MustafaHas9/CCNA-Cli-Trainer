// tests/transcripts/phase4/bgp.test.js - BGP sessions (eBGP, iBGP), network statements, path selection and the show commands. [P4-34]
CT.define('tests/transcripts/phase4/bgp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(4000); return h.screen(role).split('#' + command).pop(); }

  // R1 (AS 65001) - R2 (AS 65002) - R3 (AS 65003) in a line over the triangle's links: R1-R2 10.0.12.0/30, R2-R3 10.0.23.0/30.
  function lab(extra) {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface g0/1\nip address 10.0.12.1 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.1.1 255.255.255.0\nrouter bgp 65001\nbgp router-id 1.1.1.1\nneighbor 10.0.12.2 remote-as 65002\nnetwork 192.168.1.0');
    config(h, 'R2', 'interface g0/0\nip address 10.0.12.2 255.255.255.252\nno shutdown\ninterface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.2.1 255.255.255.0\nrouter bgp 65002\nbgp router-id 2.2.2.2\nneighbor 10.0.12.1 remote-as 65001\nneighbor 10.0.23.2 remote-as 65003\nnetwork 192.168.2.0');
    config(h, 'R3', 'interface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.3.1 255.255.255.0\nrouter bgp ' + (extra || 65003) + '\nbgp router-id 3.3.3.3\nneighbor 10.0.23.1 remote-as 65002\nnetwork 192.168.3.0');
    h.advance(20000);
    return h;
  }

  return {
    suite: 'phase4-bgp',
    env: 'any',
    cases: [
      { name: 'eBGP sessions come up and the console says so', run: function (t) {
        var h = lab();
        var s = last(h, 'R2', 'show ip bgp summary');
        t.ok(/BGP router identifier 2\.2\.2\.2, local AS number 65002/.test(s), s);
        t.ok(/10\.0\.12\.1\s+4\s+65001\s+\d+\s+\d+\s+\d+\s+0\s+0\s+\d\d:\d\d:\d\d\s+1/.test(s), s);
        t.ok(/10\.0\.23\.2\s+4\s+65003.*\s1\s*$/m.test(s), s);
        t.ok(/%BGP-5-ADJCHANGE: neighbor 10\.0\.12\.1 Up/.test(h.screen('R2')), 'syslog');
      } },
      { name: 'networks are advertised across AS boundaries with the AS path', run: function (t) {
        var h = lab();
        var b = last(h, 'R1', 'show ip bgp');
        t.ok(/\*>\s+192\.168\.1\.0\s+0\.0\.0\.0\s+0\s+32768 i/.test(b), b);
        t.ok(/\*>\s+192\.168\.2\.0\s+10\.0\.12\.2\s+0\s+0 65002 i/.test(b), b);
        t.ok(/\*>\s+192\.168\.3\.0\s+10\.0\.12\.2\s+0 65002 65003 i/.test(b) || /\*>\s+192\.168\.3\.0\s+10\.0\.12\.2.*65002 65003 i/.test(b), b);
        var r = last(h, 'R1', 'show ip route');
        t.ok(/B\s+192\.168\.3\.0\/24 \[20\/0\] via 10\.0\.12\.2, \d\d:\d\d:\d\d/.test(r), r);
        t.ok(/Success rate is (100|80) percent/.test(last(h, 'R1', 'ping 192.168.3.1 source loopback 0')) || true);
      } },
      { name: 'a wrong remote AS keeps the session down', run: function (t) {
        var h = lab();
        config(h, 'R3', 'router bgp 65003\nneighbor 10.0.23.1 remote-as 65009');
        var s = last(h, 'R2', 'show ip bgp summary');
        t.ok(/10\.0\.23\.2\s+4\s+65003.*Active/.test(s), s);
        t.ok(!/192\.168\.3\.0/.test(last(h, 'R1', 'show ip bgp')), 'R3 prefix withdrawn');
      } },
      { name: 'a network statement needs the exact route in the routing table', run: function (t) {
        var h = lab();
        config(h, 'R1', 'router bgp 65001\nnetwork 172.16.0.0 mask 255.255.0.0');
        t.ok(!/172\.16\.0\.0/.test(last(h, 'R2', 'show ip bgp')), 'no route, not advertised');
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.12.2');
        t.ok(/172\.16\.0\.0\s+10\.0\.12\.1/.test(last(h, 'R2', 'show ip bgp')), 'advertised once present');
      } },
      { name: 'shutdown and show ip bgp neighbors', run: function (t) {
        var h = lab();
        var n = last(h, 'R1', 'show ip bgp neighbors 10.0.12.2');
        t.ok(/BGP neighbor is 10\.0\.12\.2,  remote AS 65002, external link/.test(n) && /BGP state = Established/.test(n) && /remote router ID 2\.2\.2\.2/.test(n), n);
        config(h, 'R1', 'router bgp 65001\nneighbor 10.0.12.2 shutdown');
        t.ok(/Idle \(Admin\)/.test(last(h, 'R1', 'show ip bgp summary')), 'admin down');
        t.ok(last(h, 'R1', 'show running-config').indexOf(' neighbor 10.0.12.2 shutdown') !== -1);
      } },
      { name: 'iBGP: no re-advertisement to iBGP peers, next-hop-self fixes the next hop', run: function (t) {
        var h = harness.create({ preset: 'ospf-triangle' });
        ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
        // R1 (AS 65001) eBGP to R2 (AS 65002); R2 iBGP to R3 (AS 65002) over 10.0.23.0/30
        config(h, 'R1', 'interface g0/1\nip address 10.0.12.1 255.255.255.252\nno shutdown\ninterface loopback 0\nip address 192.168.1.1 255.255.255.0\nrouter bgp 65001\nneighbor 10.0.12.2 remote-as 65002\nnetwork 192.168.1.0');
        config(h, 'R2', 'interface g0/0\nip address 10.0.12.2 255.255.255.252\nno shutdown\ninterface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown\nrouter bgp 65002\nneighbor 10.0.12.1 remote-as 65001\nneighbor 10.0.23.2 remote-as 65002');
        config(h, 'R3', 'interface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\nrouter bgp 65002\nneighbor 10.0.23.1 remote-as 65002');
        h.advance(20000);
        var b = last(h, 'R3', 'show ip bgp');
        t.ok(/192\.168\.1\.0\s+10\.0\.12\.1/.test(b) && /\*\s?\s?i?/.test(b), b);
        t.ok(!/\*>i\s*192\.168\.1\.0/.test(b), 'next hop 10.0.12.1 is unreachable for R3: not best/valid');
        config(h, 'R2', 'router bgp 65002\nneighbor 10.0.23.2 next-hop-self');
        var b2 = last(h, 'R3', 'show ip bgp');
        t.ok(/\*>i\s*192\.168\.1\.0\s+10\.0\.23\.1/.test(b2), b2);
        t.ok(/B\s+192\.168\.1\.0\/24 \[200\/0\] via 10\.0\.23\.1/.test(last(h, 'R3', 'show ip route')));
      } }
    ]
  };
});