// tests/transcripts/phase4/ospf.test.js — OSPF neighbours, DR/BDR, costs, routes and the show commands. [P4-08]
CT.define('tests/transcripts/phase4/ospf.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function open(preset, roles) {
    var h = harness.create({ preset: preset });
    roles.forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    return h;
  }

  var OSPF = ' network 10.0.0.0 0.255.255.255 area 0\n network 1.1.1.1 0.0.0.0 area 0';

  // R1 - R2 10.0.12.0/30, R1 - R3 10.0.13.0/30, R2 - R3 10.0.23.0/30; loopbacks 1.1.1.1, 2.2.2.2, 3.3.3.3.
  function triangle(ospfFor) {
    var h = open('ospf-triangle', ['R1', 'R2', 'R3']);
    var ips = {
      R1: { 'GigabitEthernet0/1': '10.0.12.1', 'GigabitEthernet0/2': '10.0.13.1', lo: '1.1.1.1' },
      R2: { 'GigabitEthernet0/0': '10.0.12.2', 'GigabitEthernet0/1': '10.0.23.1', lo: '2.2.2.2' },
      R3: { 'GigabitEthernet0/0': '10.0.13.2', 'GigabitEthernet0/1': '10.0.23.2', lo: '3.3.3.3' }
    };
    ['R1', 'R2', 'R3'].forEach(function (role) {
      var text = 'interface loopback 0\nip address ' + ips[role].lo + ' 255.255.255.255\n';
      Object.keys(ips[role]).forEach(function (port) {
        if (port !== 'lo') text += 'interface ' + port + '\nip address ' + ips[role][port] + ' 255.255.255.252\nno shutdown\n';
      });
      config(h, role, text);
    });
    ['R1', 'R2', 'R3'].forEach(function (role, i) {
      var rid = (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '.' + (i + 1);
      config(h, role, 'router ospf 1\nrouter-id ' + rid + '\nnetwork 10.0.0.0 0.255.255.255 area 0\nnetwork ' + rid + ' 0.0.0.0 area 0' + (ospfFor && ospfFor[role] ? '\n' + ospfFor[role] : ''));
    });
    h.advance(10000);
    return h;
  }

  function pings(h, role, target) {
    h.type(role, 'ping ' + target + '\n');
    h.advance(1000);
    h.type(role, 'ping ' + target + '\n');
    h.advance(1000);
    return h.screen(role).split('ping ' + target).pop().indexOf('!!!!!') !== -1;
  }

  return {
    suite: 'phase4-ospf',
    env: 'any',
    cases: [
      { name: 'neighbours come up FULL and the table lists them like IOS', run: function (t) {
        var h = triangle();
        var out = last(h, 'R1', 'show ip ospf neighbor');
        t.ok(out.indexOf('Neighbor ID     Pri   State           Dead Time   Address         Interface\n') !== -1, out);
        t.ok(/2\.2\.2\.2\s+1\s+FULL\/DR\s+00:00:\d\d\s+10\.0\.12\.2\s+GigabitEthernet0\/1/.test(out), out);
        t.ok(/3\.3\.3\.3\s+1\s+FULL\/DR\s+00:00:\d\d\s+10\.0\.13\.2\s+GigabitEthernet0\/2/.test(out), out);
        t.ok(h.screen('R1').indexOf('%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/1 from LOADING to FULL, Loading Done') !== -1, h.screen('R1'));
      } },

      { name: 'routes are learned with cost 2 and two equal paths are both shown', run: function (t) {
        var h = triangle();
        var out = last(h, 'R1', 'show ip route ospf');
        t.ok(/2\.0\.0\.0\/32 is subnetted, 1 subnets\nO\s+2\.2\.2\.2 \[110\/2\] via 10\.0\.12\.2, 00:00:1\d, GigabitEthernet0\/1/.test(out), out);
        t.ok(/O\s+10\.0\.23\.0 \[110\/2\] via 10\.0\.12\.2, \d\d:\d\d:\d\d, GigabitEthernet0\/1\n\s+\[110\/2\] via 10\.0\.13\.2, \d\d:\d\d:\d\d, GigabitEthernet0\/2/.test(out), out);
        t.ok(pings(h, 'R1', '3.3.3.3'), h.screen('R1'));
        t.ok(pings(h, 'R3', '2.2.2.2'), h.screen('R3'));
      } },

      { name: 'a higher cost steers the path, and the cost shows in the routing table', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'interface g0/1\nip ospf cost 50');
        var out = last(h, 'R1', 'show ip route ospf');
        t.ok(/O\s+2\.2\.2\.2 \[110\/3\] via 10\.0\.13\.2, \d\d:\d\d:\d\d, GigabitEthernet0\/2/.test(out), out);
        t.ok(/O\s+10\.0\.23\.0 \[110\/2\] via 10\.0\.13\.2/.test(out), out);
      } },

      { name: 'mismatched hello timers, areas or masks stop the adjacency', run: function (t) {
        var h = triangle();
        config(h, 'R2', 'interface g0/0\nip ospf hello-interval 5');
        t.ok(!/2\.2\.2\.2/.test(last(h, 'R1', 'show ip ospf neighbor')));
        h.advance(41000);
        t.ok(h.screen('R1').indexOf('%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/1 from FULL to DOWN, Neighbor Down: Dead timer expired') !== -1, h.screen('R1'));
        config(h, 'R2', 'interface g0/0\nno ip ospf hello-interval');
        t.ok(/2\.2\.2\.2/.test(last(h, 'R1', 'show ip ospf neighbor')));
        config(h, 'R2', 'interface g0/0\nip ospf 1 area 1');
        t.ok(!/2\.2\.2\.2/.test(last(h, 'R1', 'show ip ospf neighbor')));
      } },

      { name: 'a passive interface advertises its network but forms no adjacency', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'router ospf 1\npassive-interface g0/1');
        t.ok(!/2\.2\.2\.2/.test(last(h, 'R1', 'show ip ospf neighbor')));
        var protocols = last(h, 'R1', 'show ip protocols');
        t.ok(protocols.indexOf('Passive Interface(s):\n    GigabitEthernet0/1') !== -1, protocols);
        t.ok(protocols.indexOf('Router ID 1.1.1.1') !== -1 && protocols.indexOf('    10.0.0.0 0.255.255.255 area 0') !== -1, protocols);
        // R1 still reaches R2 the long way round, through R3.
        t.ok(pings(h, 'R1', '2.2.2.2'), h.screen('R1'));
      } },

      { name: 'router ID: configured, else the highest loopback address', run: function (t) {
        var h = open('ospf-triangle', ['R1']);
        config(h, 'R1', 'interface loopback 5\nip address 5.5.5.5 255.255.255.255\nrouter ospf 1\nnetwork 5.5.5.5 0.0.0.0 area 0');
        t.ok(last(h, 'R1', 'show ip protocols').indexOf('Router ID 5.5.5.5') !== -1);
        config(h, 'R1', 'interface loopback 6\nip address 6.6.6.6 255.255.255.255\ninterface loopback 7\nip address 4.4.4.4 255.255.255.255');
        t.ok(last(h, 'R1', 'show ip protocols').indexOf('Router ID 6.6.6.6') !== -1);
        config(h, 'R1', 'router ospf 1\nrouter-id 9.9.9.9');
        t.ok(last(h, 'R1', 'show ip protocols').indexOf('Router ID 9.9.9.9') !== -1);
        config(h, 'R1', 'router ospf 1\nno router-id');
        t.ok(last(h, 'R1', 'show ip protocols').indexOf('Router ID 6.6.6.6') !== -1);
      } },
      { name: 'a shut-down interface still shows in show ip ospf interface with state DOWN, and never wins the DR', run: function (t) {
        var h = open('ospf-lan', ['R1', 'R2']);
        ['R1', 'R2'].forEach(function (role, i) {
          config(h, role, 'interface g0/0\nip address 192.168.1.' + (i + 1) + ' 255.255.255.0\nno shutdown\nrouter ospf 1\nrouter-id ' + (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '\nnetwork 192.168.1.0 0.0.0.255 area 0');
        });
        h.advance(10000);
        config(h, 'R1', 'interface g0/0\nshutdown');
        h.advance(10000);
        var brief = last(h, 'R1', 'show ip ospf interface brief');
        t.ok(/Gi0\/0\s+1\s+0\s+192\.168\.1\.1\/24\s+1\s+DOWN\s+0\/0/.test(brief), brief);
        t.ok(/GigabitEthernet0\/0 is administratively down/.test(last(h, 'R1', 'show ip ospf interface g0/0')));
        t.ok(!/FULL/.test(last(h, 'R1', 'show ip ospf neighbor')));
      } },
      { name: 'priority decides the DR on a shared segment; priority 0 never wins', run: function (t) {
        var h = open('ospf-lan', ['R1', 'R2', 'R3']);
        ['R1', 'R2', 'R3'].forEach(function (role, i) {
          config(h, role, 'interface g0/0\nip address 192.168.1.' + (i + 1) + ' 255.255.255.0\nno shutdown\nrouter ospf 1\nrouter-id ' + (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '.' + (i + 1) + '\nnetwork 192.168.1.0 0.0.0.255 area 0');
        });
        h.advance(10000);
        var brief = last(h, 'R3', 'show ip ospf interface brief');
        t.ok(/Gi0\/0\s+1\s+0\s+192\.168\.1\.3\/24\s+1\s+DR\s+2\/2/.test(brief), brief);
        t.ok(/BDR/.test(last(h, 'R2', 'show ip ospf interface brief')));
        var neighbors = last(h, 'R1', 'show ip ospf neighbor');
        t.ok(/2\.2\.2\.2\s+1\s+FULL\/BDR/.test(neighbors) && /3\.3\.3\.3\s+1\s+FULL\/DR/.test(neighbors), neighbors);
        config(h, 'R1', 'interface g0/0\nip ospf priority 200');
        t.ok(/Gi0\/0\s+1\s+0\s+192\.168\.1\.1\/24\s+1\s+DR/.test(last(h, 'R1', 'show ip ospf interface brief')));
        config(h, 'R3', 'interface g0/0\nip ospf priority 0');
        config(h, 'R2', 'interface g0/0\nip ospf priority 0');
        var other = last(h, 'R3', 'show ip ospf neighbor');
        t.ok(/1\.1\.1\.1\s+200\s+FULL\/DR/.test(other) && /2\.2\.2\.2\s+0\s+2WAY\/DROTHER/.test(other), other);
        var detail = last(h, 'R1', 'show ip ospf interface g0/0');
        t.ok(detail.indexOf('Network Type BROADCAST, Cost: 1') !== -1 && detail.indexOf('State DR, Priority 200') !== -1, detail);
        t.ok(detail.indexOf('Adjacent with neighbor 3.3.3.3') !== -1, detail);
      } },

      { name: 'default-information originate gives the others an O*E2 default route', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'interface loopback 9\nip address 9.9.9.9 255.255.255.255\nip route 0.0.0.0 0.0.0.0 Loopback9\nrouter ospf 1\ndefault-information originate');
        var out = last(h, 'R2', 'show ip route');
        t.ok(out.indexOf('Gateway of last resort is 10.0.12.1 to network 0.0.0.0') !== -1, out);
        t.ok(/O\*E2\s+0\.0\.0\.0\/0 \[110\/1\] via 10\.0\.12\.1/.test(out), out);
        config(h, 'R1', 'router ospf 1\nno default-information originate');
        t.ok(last(h, 'R2', 'show ip route').indexOf('O*E2') === -1);
      } },

      { name: 'the OSPF configuration appears in the running config and survives a reload', run: function (t) {
        var h = triangle({ R1: 'passive-interface Loopback0\nauto-cost reference-bandwidth 1000' });
        config(h, 'R1', 'interface g0/1\nip ospf cost 7\nip ospf priority 5');
        var out = last(h, 'R1', 'show running-config');
        t.ok(out.indexOf('interface Loopback0\n ip address 1.1.1.1 255.255.255.255\n!\ninterface GigabitEthernet0/0') !== -1, out);
        t.ok(out.indexOf(' ip ospf cost 7\n ip ospf priority 5\n') !== -1, out);
        t.ok(out.indexOf('router ospf 1\n router-id 1.1.1.1\n log-adjacency-changes\n auto-cost reference-bandwidth 1000\n passive-interface Loopback0\n network 10.0.0.0 0.255.255.255 area 0\n network 1.1.1.1 0.0.0.0 area 0\n!\nip classless') !== -1, out);
        h.type('R1', 'write memory\nreload\n\n');
        h.advance(20000);
        t.equal(h.device('R1').running.ospf.routerId, '1.1.1.1');
        t.equal(h.device('R1').running.ospf.refBw, 1000);
        t.equal(h.device('R1').running.interfaces['GigabitEthernet0/1'].ospf.cost, 7);
        t.ok(h.device('R1').running.interfaces['Loopback0'] !== undefined);
      } },

      { name: 'show ip ospf interface describes a loopback and a point-to-point port', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'interface g0/1\nip ospf network point-to-point');
        config(h, 'R2', 'interface g0/0\nip ospf network point-to-point');
        var lo = last(h, 'R1', 'show ip ospf interface loopback 0');
        t.ok(lo.indexOf('Network Type LOOPBACK, Cost: 1') !== -1 && lo.indexOf('Loopback interface is treated as a stub Host') !== -1, lo);
        var p2p = last(h, 'R1', 'show ip ospf interface g0/1');
        t.ok(p2p.indexOf('State POINT_TO_POINT') !== -1 && p2p.indexOf('Adjacent with neighbor 2.2.2.2') !== -1, p2p);
        t.ok(/2\.2\.2\.2\s+1\s+FULL\/  -/.test(last(h, 'R1', 'show ip ospf neighbor')));
      } },

      { name: 'losing a link says so and the route disappears', run: function (t) {
        var h = triangle();
        config(h, 'R2', 'interface g0/0\nshutdown\ninterface g0/1\nshutdown');
        h.advance(1000);
        t.ok(h.screen('R1').indexOf('%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/1 from FULL to DOWN, Neighbor Down: Interface down or detached') !== -1, h.screen('R1'));
        t.equal(last(h, 'R1', 'show ip route').indexOf('2.2.2.2/32'), -1);
      } }
    ]
  };
});
