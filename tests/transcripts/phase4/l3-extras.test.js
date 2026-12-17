// tests/transcripts/phase4/l3-extras.test.js — DHCP server and relay, IPv6 and OSPFv3 on the multilayer switch (NAT stays unavailable). [P4-25]
CT.define('tests/transcripts/phase4/l3-extras.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(4000); return h.screen(role).split('#' + command).pop(); }

  // SW1: VLAN 10 on Fa0/1 (R1) and VLAN 20 on Fa0/2 (R2); Gi0/1 is a routed port to R3 (10.0.30.2/30).
  function lab() {
    var h = harness.create({ preset: 'l3-switch' });
    ['SW1', 'R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'vlan 10\nvlan 20\ninterface fa0/1\nswitchport mode access\nswitchport access vlan 10\ninterface fa0/2\nswitchport mode access\nswitchport access vlan 20\n' +
      'interface vlan 10\nip address 10.0.10.1 255.255.255.0\nno shutdown\ninterface vlan 20\nip address 10.0.20.1 255.255.255.0\nno shutdown\n' +
      'interface g0/1\nno switchport\nip address 10.0.30.1 255.255.255.252\nno shutdown\nexit\nip routing');
    h.advance(15000);
    return h;
  }

  return {
    suite: 'phase4-l3-extras',
    env: 'any',
    cases: [
      { name: 'the switch is a DHCP server for a client on an SVI subnet', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ip dhcp excluded-address 10.0.10.1 10.0.10.10\nip dhcp pool VLAN10\nnetwork 10.0.10.0 255.255.255.0\ndefault-router 10.0.10.1\ndns-server 8.8.8.8');
        config(h, 'R1', 'interface g0/0\nip address dhcp\nno shutdown');
        h.advance(15000);
        var b = last(h, 'R1', 'show ip interface brief');
        t.ok(/GigabitEthernet0\/0\s+10\.0\.10\.11\s+YES DHCP\s+up\s+up/.test(b), b);
        var bind = last(h, 'SW1', 'show ip dhcp binding');
        t.ok(/10\.0\.10\.11\s+\S+\s+\S+/.test(bind), bind);
        var r = last(h, 'R1', 'show ip route');
        t.ok(/S\*\s+0\.0\.0\.0\/0 \[254\/0\] via 10\.0\.10\.1/.test(r), r);
      } },
      { name: 'ip helper-address on an SVI relays to a server behind a routed port', run: function (t) {
        var h = lab();
        config(h, 'R3', 'interface g0/0\nip address 10.0.30.2 255.255.255.252\nno shutdown\nexit\nip route 10.0.20.0 255.255.255.0 10.0.30.1\n' +
          'ip dhcp excluded-address 10.0.20.1 10.0.20.10\nip dhcp pool VLAN20\nnetwork 10.0.20.0 255.255.255.0\ndefault-router 10.0.20.1');
        config(h, 'SW1', 'interface vlan 20\nip helper-address 10.0.30.2');
        config(h, 'R2', 'interface g0/0\nip address dhcp\nno shutdown');
        h.advance(20000);
        var b = last(h, 'R2', 'show ip interface brief');
        t.ok(/GigabitEthernet0\/0\s+10\.0\.20\.11\s+YES DHCP\s+up\s+up/.test(b), b);
        t.ok(last(h, 'SW1', 'show running-config').indexOf(' ip helper-address 10.0.30.2') !== -1, 'helper in the running-config');
      } },
      { name: 'IPv6 routing between SVIs and with OSPFv3', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ipv6 unicast-routing\ninterface vlan 10\nipv6 address 2001:db8:10::1/64\ninterface vlan 20\nipv6 address 2001:db8:20::1/64');
        config(h, 'R1', 'interface g0/0\nipv6 address 2001:db8:10::2/64\nno shutdown\nexit\nipv6 route ::/0 2001:db8:10::1');
        config(h, 'R2', 'interface g0/0\nipv6 address 2001:db8:20::2/64\nno shutdown\nexit\nipv6 route ::/0 2001:db8:20::1');
        h.advance(5000);
        var p = last(h, 'R1', 'ping 2001:db8:10::1');
        t.ok(/Success rate is (100|80) percent/.test(p), p);
        var q = last(h, 'R1', 'ping 2001:db8:20::2');
        t.ok(/Success rate is (100|80) percent/.test(q), q);
        var c = last(h, 'SW1', 'show running-config');
        t.ok(c.indexOf('ipv6 unicast-routing') !== -1 && c.indexOf('ipv6 cef') === -1, c);
        var s = last(h, 'SW1', 'show ipv6 interface brief');
        t.ok(/Vlan10\s+\[up\/up\]/.test(s) && /2001:DB8:10::1/.test(s), s);
      } },
      { name: 'OSPFv3 forms over an SVI and a routed port', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ipv6 unicast-routing\ninterface vlan 10\nipv6 address 2001:db8:10::1/64\nipv6 ospf 1 area 0\nexit\nipv6 router ospf 1\nrouter-id 9.9.9.9');
        config(h, 'R1', 'ipv6 unicast-routing\ninterface g0/0\nipv6 address 2001:db8:10::2/64\nipv6 ospf 1 area 0\nno shutdown\nexit\nipv6 router ospf 1\nrouter-id 1.1.1.1');
        h.advance(40000);
        var n = last(h, 'SW1', 'show ipv6 ospf neighbor');
        t.ok(/1\.1\.1\.1\s+1\s+FULL\/\w+\s+\d\d:\d\d:\d\d\s+\d+\s+Vlan10/.test(n), n);
      } },
      { name: 'NAT is not available on the multilayer switch', run: function (t) {
        var h = lab();
        var out = last(h, 'SW1', 'conf t\nip nat inside source list 1 interface vlan 10 overload');
        t.ok(/Invalid input|not implemented/.test(out) || /% /.test(out), out);
        var r = last(h, 'SW1', 'show ip nat translations');
        t.ok(/% (Invalid|Unrecognized|Ambiguous)|% Trainer/.test(r) || r.trim() === '', r);
      } }
    ]
  };
});