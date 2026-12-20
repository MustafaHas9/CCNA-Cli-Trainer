// tests/transcripts/phase4/polish.test.js - fixes found by exploratory testing: /32 routes, the syslog buffer. [P4-36]
CT.define('tests/transcripts/phase4/polish.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function last(h, role, command) { h.type(role, command + '\n'); h.advance(500); return h.screen(role).split('#' + command).pop(); }

  return {
    suite: 'phase4-polish',
    env: 'any',
    cases: [
      { name: 'a /32 loopback shows one C route and no L route', run: function (t) {
        var h = harness.create({ preset: 'r1-only' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nint lo0\nip address 1.1.1.1 255.255.255.255\nend\n');
        var r = last(h, 'R1', 'show ip route');
        t.ok(r.indexOf('C        1.1.1.1 is directly connected, Loopback0') !== -1, r);
        t.ok(r.indexOf('L        1.1.1.1') === -1, r);
      } },
      { name: 'show logging counts console messages and lists them once buffered logging is on', run: function (t) {
        var h = harness.create({ preset: 'r1-sw1' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nlogging buffered 8192\nint g0/0\nno shut\nend\n');
        h.advance(60000);
        var s = last(h, 'R1', 'show logging');
        t.ok(/Console logging: level debugging, [1-9]\d* messages logged/.test(s), s);
        t.ok(/Log Buffer \(8192 bytes\):/.test(s), s);
        t.ok(/\*[A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d\.\d{3}: %LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0\/0, changed state to up/.test(s), s);
      } },
      { name: 'show ip route <address> describes the longest match, and says so when nothing matches', run: function (t) {
        var h = harness.create({ preset: 'ospf-triangle' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nint lo5\nip address 10.0.0.1 255.255.255.0\nend\n');
        var r = last(h, 'R1', 'show ip route 10.0.0.77');
        t.ok(r.indexOf('Routing entry for 10.0.0.0/24') !== -1 && r.indexOf('Known via "connected", distance 0, metric 0 (connected, via interface)') !== -1 && r.indexOf('* directly connected, via Loopback5') !== -1, r);
        t.ok(last(h, 'R1', 'show ip route 172.16.0.1').indexOf('% Network not in table') !== -1);
        t.ok(last(h, 'R1', 'show ip route 10.0.0.0 255.255.255.0').indexOf('Routing entry for 10.0.0.0/24') !== -1);
      } },
      { name: 'enable at the privileged prompt is accepted and does nothing', run: function (t) {
        var h = harness.create({ preset: 'r1-only' });
        h.open('R1'); h.type('R1', 'enable\n');
        var r = last(h, 'R1', 'enable');
        t.ok(r.indexOf('%') === -1, r);
        t.ok(/R1#\s*$|Router#\s*$/.test(r), r);
      } },
      { name: 'show standby brief lists a group whose interface is down as Init', run: function (t) {
        var h = harness.create({ preset: 'ospf-triangle' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nip address 10.9.0.2 255.255.255.0\nstandby 1 ip 10.9.0.1\nstandby 1 priority 120\nend\n');
        var r = last(h, 'R1', 'show standby brief');
        t.ok(/Gi0\/0\s+1\s+120\s+Init\s+unknown\s+unknown\s+10\.9\.0\.1/.test(r), r);
      } },
      { name: 'incomplete or wrong interface commands report IOS errors, not "not implemented"', run: function (t) {
        var h = harness.create({ preset: 'r1-only' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\n');
        ['ip address 10.1.1.1', 'ip address', 'ip', 'description'].forEach(function (c) {
          var r = last(h, 'R1', c);
          t.ok(r.indexOf('% Incomplete command.') !== -1 && r.indexOf('not implemented') === -1, c + ' -> ' + r);
          t.ok(/Router\(config-if\)#\s*$/.test(r), 'stays in interface mode after ' + c + ': ' + r);
        });
        var r = last(h, 'R1', 'shutdown now');
        t.ok(r.indexOf("% Invalid input detected at '^' marker.") !== -1 && r.indexOf('not implemented') === -1, r);
      } },
      { name: 'show running-config interface, show privilege/users/ssh and switchport voice vlan', run: function (t) {
        var h = harness.create({ preset: 'lab-full' });
        h.open('R1'); h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/1\nip address 10.1.1.1 255.255.255.0\nend\n');
        var r = last(h, 'R1', 'show running-config interface g0/1');
        t.ok(r.indexOf('interface GigabitEthernet0/1\n ip address 10.1.1.1 255.255.255.0') !== -1 && /\nend\s/.test(r) && r.indexOf('interface GigabitEthernet0/0') === -1, r);
        t.ok(last(h, 'R1', 'show privilege').indexOf('Current privilege level is 15') !== -1);
        t.ok(last(h, 'R1', 'show users').indexOf('con 0') !== -1);
        t.ok(last(h, 'R1', 'show ssh').indexOf('%No SSHv2 server connections running.') !== -1);
        h.open('SW1'); h.type('SW1', 'enable\nterminal length 0\nconf t\nvlan 20\nint f0/2\nswitchport mode access\nswitchport access vlan 10\nswitchport voice vlan 20\nend\n');
        var s = last(h, 'SW1', 'show running-config interface f0/2');
        t.ok(s.indexOf(' switchport access vlan 10\n switchport mode access\n switchport voice vlan 20') !== -1, s);
        t.ok(last(h, 'SW1', 'show interfaces f0/2 switchport').indexOf('Voice VLAN: 20 (VLAN0020)') !== -1);
      } }
    ]
  };
});