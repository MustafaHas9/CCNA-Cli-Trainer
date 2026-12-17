// tests/transcripts/phase4/l3-switching.test.js — SVIs, ip routing, routed ports and static routes on a multilayer switch. [P4-19]
CT.define('tests/transcripts/phase4/l3-switching.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(4000);
    return h.screen(role).split('#' + command).pop();
  }

  // SW1: VLAN 10 (Fa0/1, R1 10.0.10.2) and VLAN 20 (Fa0/2, R2 10.0.20.2); Gi0/1 is a routed port to R3 (10.0.30.2/30).
  function lab(routing) {
    var h = harness.create({ preset: 'l3-switch' });
    ['SW1', 'R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'vlan 10\nvlan 20\ninterface fa0/1\nswitchport mode access\nswitchport access vlan 10\ninterface fa0/2\nswitchport mode access\nswitchport access vlan 20\n' +
      'interface vlan 10\nip address 10.0.10.1 255.255.255.0\nno shutdown\ninterface vlan 20\nip address 10.0.20.1 255.255.255.0\nno shutdown\n' +
      'interface g0/1\nno switchport\nip address 10.0.30.1 255.255.255.252\nno shutdown' + (routing ? '\nexit\nip routing' : ''));
    config(h, 'R1', 'interface g0/0\nip address 10.0.10.2 255.255.255.0\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.0.10.1');
    config(h, 'R2', 'interface g0/0\nip address 10.0.20.2 255.255.255.0\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.0.20.1');
    config(h, 'R3', 'interface g0/0\nip address 10.0.30.2 255.255.255.252\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.0.30.1');
    h.advance(15000);
    return h;
  }

  function ping(t, h, from, target, ok) {
    var out = last(h, from, 'ping ' + target);
    t.ok(ok ? out.indexOf('!!!!') !== -1 : out.indexOf('Success rate is 0 percent') !== -1, out);
  }

  return {
    suite: 'phase4-l3-switching',
    env: 'any',
    cases: [
      { name: 'SVIs come up with their VLAN and show in show ip interface brief', run: function (t) {
        var h = lab(true);
        var b = last(h, 'SW1', 'show ip interface brief');
        t.ok(/Vlan10\s+10\.0\.10\.1\s+YES manual up\s+up/.test(b) && /Vlan20\s+10\.0\.20\.1\s+YES manual up\s+up/.test(b), b);
        t.ok(/GigabitEthernet0\/1\s+10\.0\.30\.1\s+YES manual up\s+up/.test(b), b);
      } },
      { name: 'an SVI is up/down while no port carries its VLAN', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'interface vlan 30\nip address 10.0.40.1 255.255.255.0\nno shutdown');
        var b = last(h, 'SW1', 'show ip interface brief');
        t.ok(/Vlan30\s+10\.0\.40\.1\s+YES manual up\s+down/.test(b) || /Vlan30\s+10\.0\.40\.1\s+YES manual down\s+down/.test(b), b);
      } },
      { name: 'the switch pings its own SVIs and the hosts behind them', run: function (t) {
        var h = lab(true);
        ping(t, h, 'SW1', '10.0.10.2', true);
        ping(t, h, 'SW1', '10.0.20.2', true);
        ping(t, h, 'SW1', '10.0.30.2', true);
      } },
      { name: 'with ip routing the switch routes between VLANs and the routed port', run: function (t) {
        var h = lab(true);
        ping(t, h, 'R1', '10.0.20.2', true);
        ping(t, h, 'R2', '10.0.10.2', true);
        ping(t, h, 'R1', '10.0.30.2', true);
        ping(t, h, 'R3', '10.0.20.2', true);
      } },
      { name: 'without ip routing the VLANs stay isolated', run: function (t) {
        var h = lab(false);
        ping(t, h, 'R1', '10.0.20.2', false);
        config(h, 'SW1', 'ip routing');
        ping(t, h, 'R1', '10.0.20.2', true);
        config(h, 'SW1', 'no ip routing');
        ping(t, h, 'R2', '10.0.10.2', false);
      } },
      { name: 'show ip route lists connected, local and static routes', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'ip route 192.168.0.0 255.255.255.0 10.0.10.2');
        var r = last(h, 'SW1', 'show ip route');
        t.ok(/C\s+10\.0\.10\.0\/24 is directly connected, Vlan10/.test(r) && /C\s+10\.0\.30\.0\/30 is directly connected, GigabitEthernet0\/1/.test(r), r);
        t.ok(/L\s+10\.0\.20\.1\/32 is directly connected, Vlan20/.test(r) && /S\s+192\.168\.0\.0\/24 \[1\/0\] via 10\.0\.10\.2/.test(r), r);
      } },
      { name: 'running-config shows ip routing, SVIs and the routed port', run: function (t) {
        var h = lab(true);
        var c = last(h, 'SW1', 'show running-config');
        t.ok(c.indexOf('\nip routing\n') !== -1, c);
        t.ok(c.indexOf('interface Vlan10\n ip address 10.0.10.1 255.255.255.0') !== -1, c);
        t.ok(c.indexOf('interface GigabitEthernet0/1\n no switchport\n ip address 10.0.30.1 255.255.255.252') !== -1, c);
        t.ok(c.indexOf('interface Vlan1\n') !== -1 && c.indexOf('interface Vlan1\n') < c.indexOf('interface Vlan10\n'), 'Vlan1 comes before Vlan10');
      } },
      { name: 'switchport turns a routed port back into a switch port', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'interface g0/1\nswitchport');
        var c = last(h, 'SW1', 'show running-config');
        t.ok(c.indexOf('interface GigabitEthernet0/1\n no switchport') === -1, c);
        t.ok(last(h, 'SW1', 'show ip interface brief').indexOf('10.0.30.1') === -1, 'address is gone');
      } },
      { name: 'OSPF runs on SVIs and routed ports of the switch', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'router ospf 1\nrouter-id 9.9.9.9\nnetwork 10.0.0.0 0.255.255.255 area 0');
        config(h, 'R1', 'interface loopback 1\nip address 1.1.1.1 255.255.255.255\nno ip route 0.0.0.0 0.0.0.0 10.0.10.1\nrouter ospf 1\nrouter-id 1.1.1.1\nnetwork 0.0.0.0 255.255.255.255 area 0');
        config(h, 'R3', 'interface loopback 1\nip address 3.3.3.3 255.255.255.255\nno ip route 0.0.0.0 0.0.0.0 10.0.30.1\nrouter ospf 1\nrouter-id 3.3.3.3\nnetwork 0.0.0.0 255.255.255.255 area 0');
        h.advance(60000);
        var n = last(h, 'SW1', 'show ip ospf neighbor');
        t.ok(/1\.1\.1\.1\s+1\s+FULL\/\w+\s+\d\d:\d\d:\d\d\s+10\.0\.10\.2\s+Vlan10/.test(n) && /3\.3\.3\.3\s+1\s+FULL\/\w+\s+\d\d:\d\d:\d\d\s+10\.0\.30\.2\s+GigabitEthernet0\/1/.test(n), n);
        var r = last(h, 'SW1', 'show ip route ospf');
        t.ok(/O\s+1\.1\.1\.1 \[110\/2\] via 10\.0\.10\.2, [\d:]+, Vlan10/.test(r) && /O\s+3\.3\.3\.3 \[110\/\d\] via 10\.0\.30\.2/.test(r), r);
        ping(t, h, 'R1', '3.3.3.3', true);
      } },
      { name: 'HSRP runs on an SVI against a router', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'interface fa0/2\nswitchport access vlan 10');
        config(h, 'R2', 'interface g0/0\nip address 10.0.10.3 255.255.255.0\nno ip route 0.0.0.0 0.0.0.0 10.0.20.1\nip route 0.0.0.0 0.0.0.0 10.0.10.254');
        config(h, 'SW1', 'interface vlan 10\nstandby 1 ip 10.0.10.254\nstandby 1 priority 110\nstandby 1 preempt');
        config(h, 'R1', 'interface g0/0\nstandby 1 ip 10.0.10.254');
        h.advance(20000);
        var b = last(h, 'SW1', 'show standby brief');
        t.ok(/Vl10\s+1\s+110 P Active\s+local\s+10\.0\.10\.2\s+10\.0\.10\.254/.test(b), b);
        ping(t, h, 'R2', '10.0.10.254', true);
        ping(t, h, 'R2', '10.0.30.2', true);
      } },
      { name: 'an access list on an SVI filters routed traffic', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'ip access-list extended BLOCK\ndeny icmp 10.0.10.0 0.0.0.255 10.0.20.0 0.0.0.255\npermit ip any any\ninterface vlan 10\nip access-group BLOCK in');
        ping(t, h, 'R1', '10.0.20.2', false);
        ping(t, h, 'R1', '10.0.30.2', true);
        var a = last(h, 'SW1', 'show access-lists');
        t.ok(/10 deny\s+icmp 10\.0\.10\.0 0\.0\.0\.255 10\.0\.20\.0 0\.0\.0\.255 \(\d+ match/.test(a), a);
      } },      { name: 'the 2960 keeps SVIs but offers neither ip routing nor no switchport', run: function (t) {
        var h = harness.create({ preset: 'campus' });
        h.open('SW1'); h.type('SW1', 'enable\nterminal length 0\nconf t\nip routing\n');
        t.ok(/Invalid input|not implemented|Incomplete/.test(h.screen('SW1')), h.screen('SW1'));
        h.type('SW1', 'vlan 10\nexit\ninterface vlan 10\nip address 10.9.9.1 255.255.255.0\nno shutdown\nend\nshow ip interface brief\n');
        t.ok(/Vlan10\s+10\.9\.9\.1/.test(h.screen('SW1')), h.screen('SW1'));
      } },
      { name: 'a deleted SVI disappears and Vlan1 cannot be deleted', run: function (t) {
        var h = lab(true);
        config(h, 'SW1', 'no interface vlan 20');
        t.ok(last(h, 'SW1', 'show ip interface brief').indexOf('Vlan20') === -1, 'Vlan20 gone');
        h.type('SW1', 'conf t\nno interface vlan 1\n');
        t.ok(h.screen('SW1').indexOf('% Vlan1 cannot be deleted') !== -1, h.screen('SW1'));
        h.type('SW1', 'end\n');
      } }
    ]
  };
});