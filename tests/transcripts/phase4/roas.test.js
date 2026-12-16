// tests/transcripts/phase4/roas.test.js — router subinterfaces: inter-VLAN routing on a stick. [P4-05]
CT.define('tests/transcripts/phase4/roas.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  // R1 G0/0 is the router on a stick (SW1 Fa0/1). SW2's Vlan1 is re-addressed per test.
  function lab() {
    var h = harness.create({ preset: 'campus' });
    ['R1', 'SW1', 'SW2'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'hostname SW1\nvlan 10\nexit\ninterface f0/1\nswitchport mode trunk\ninterface g0/1\nswitchport mode trunk\nexit\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shut\nexit\nip default-gateway 192.168.1.1');
    config(h, 'SW2', 'hostname SW2\ninterface g0/1\nswitchport mode trunk\nswitchport trunk native vlan 1');
    config(h, 'R1', 'hostname R1\ninterface g0/0\nno shut\ninterface g0/0.10\nencapsulation dot1q 10\nip address 192.168.10.1 255.255.255.0\ninterface g0/0.1\nencapsulation dot1q 1 native\nip address 192.168.1.1 255.255.255.0');
    h.advance(3000);
    return h;
  }

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function pings(h, role, target) {
    last(h, role, 'ping ' + target);
    h.type(role, 'ping ' + target + '\n');
    h.advance(1000);
    return h.screen(role).split('ping ' + target).pop().indexOf('!!!!!') !== -1;
  }

  return {
    suite: 'phase4-roas',
    env: 'any',
    cases: [
      { name: 'the subinterface prompt, listings and routing table', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\nint g0/0.10\n');
        t.ok(h.screen('R1').indexOf('R1(config-subif)#') !== -1);
        h.type('R1', 'end\n');
        var brief = last(h, 'R1', 'show ip interface brief');
        t.ok(brief.indexOf('GigabitEthernet0/0.1   192.168.1.1     YES manual up                    up') !== -1, brief);
        t.ok(brief.indexOf('GigabitEthernet0/0.1 ') < brief.indexOf('GigabitEthernet0/0.10'), brief);
        var routes = last(h, 'R1', 'show ip route');
        t.ok(routes.indexOf('192.168.10.0/24 is directly connected, GigabitEthernet0/0.10') !== -1, routes);
        t.ok(last(h, 'R1', 'show interfaces g0/0.10').indexOf('Encapsulation 802.1Q Virtual LAN, Vlan ID  10.') !== -1);
      } },

      { name: 'hosts in two VLANs reach each other through the router', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vlan 10\nexit\ninterface vlan 1\nip address 192.168.1.3 255.255.255.0\nno shut\nexit\nip default-gateway 192.168.1.1');
        t.ok(pings(h, 'SW2', '192.168.1.2'), h.screen('SW2'));
        t.ok(pings(h, 'SW2', '192.168.10.1'), h.screen('SW2'));
        t.ok(pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
      } },

      { name: 'without a trunk toward the router the tagged and native traffic differ', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'interface f0/1\nswitchport mode access');
        t.ok(pings(h, 'SW1', '192.168.1.1'), 'untagged VLAN 1 still reaches the native subinterface');
        config(h, 'SW1', 'interface f0/1\nswitchport mode access\nswitchport access vlan 10');
        t.ok(!pings(h, 'SW1', '192.168.1.1'), h.screen('SW1'));
      } },

      { name: 'ip address needs encapsulation first, and a VLAN can be used once per port', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\nint g0/0.20\nip address 192.168.20.1 255.255.255.0\n');
        t.ok(h.screen('R1').indexOf('% Configuring IP routing on a LAN subinterface is only allowed if that') !== -1);
        h.type('R1', 'encapsulation dot1q 10\n');
        t.ok(h.screen('R1').indexOf('%VLAN 10 is already assigned to GigabitEthernet0/0.10') !== -1);
      } },

      { name: 'subinterfaces are saved, survive a reload, and can be removed', run: function (t) {
        var h = lab();
        var out = last(h, 'R1', 'show running-config');
        t.ok(out.indexOf('interface GigabitEthernet0/0.10\n encapsulation dot1Q 10\n ip address 192.168.10.1 255.255.255.0\n!') !== -1, out);
        h.type('R1', 'write memory\nreload\n\n');
        h.advance(15000);
        t.equal(h.device('R1').running.interfaces['GigabitEthernet0/0.10'].encapsulation.vlan, 10);
        h.type('R1', '\nenable\nconf t\nno interface g0/0.10\nno interface g0/1\nend\n');
        t.equal(h.device('R1').running.interfaces['GigabitEthernet0/0.10'], undefined);
        t.ok(h.screen('R1').indexOf('% Removal of physical interfaces is not permitted') !== -1);
      } },

      { name: 'shutting the port takes its subinterfaces down', run: function (t) {
        var h = lab();
        config(h, 'R1', 'int g0/0\nshutdown');
        var brief = last(h, 'R1', 'show ip interface brief');
        t.ok(/GigabitEthernet0\/0\.10\s+192\.168\.10\.1\s+YES manual administratively down down/.test(brief), brief);
      } },

      { name: 'switch ports have no subinterfaces', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\nint f0/2.10\n');
        t.ok(h.screen('SW1').indexOf('% Invalid input') !== -1);
      } }
    ]
  };
});
