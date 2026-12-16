// tests/transcripts/phase4/vlan.test.js — VLANs, access ports, trunks and their effect on traffic. [P4-04]
CT.define('tests/transcripts/phase4/vlan.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  // SW2 — SW1 — R1 — R2. R1 G0/0 (192.168.1.1) is on SW1 Fa0/1; SW2's Vlan1 (192.168.1.3) is across the SW1-SW2 link.
  function lab() {
    var h = harness.create({ preset: 'campus' });
    ['R1', 'SW1', 'SW2'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'int g0/0\nip address 192.168.1.1 255.255.255.0\nno shut');
    config(h, 'SW1', 'hostname SW1\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shut');
    config(h, 'SW2', 'hostname SW2\ninterface vlan 1\nip address 192.168.1.3 255.255.255.0\nno shut');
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
    suite: 'phase4-vlan',
    env: 'any',
    cases: [
      { name: 'show vlan brief lists created and built-in VLANs with their ports', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vlan 10\nname SALES\nexit\nint range f0/2 - 3\nswitchport mode access\nswitchport access vlan 10');
        var out = last(h, 'SW1', 'show vlan brief');
        t.ok(out.indexOf('VLAN Name                             Status    Ports\n') !== -1, out);
        t.ok(out.indexOf('10   SALES                            active    Fa0/2, Fa0/3\n') !== -1, out);
        t.ok(out.indexOf('1    default                          active    Fa0/1, Fa0/4, Fa0/5, Fa0/6\n') !== -1, out);
        t.ok(out.indexOf('1002 fddi-default') !== -1, out);
      } },

      { name: 'assigning a missing VLAN creates it and says so', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\nint f0/2\nswitchport access vlan 30\n');
        t.ok(h.screen('SW1').indexOf('% Access VLAN does not exist. Creating vlan 30') !== -1);
        t.ok(last(h, 'SW1', 'do show vlan brief').indexOf('30   VLAN0030') !== -1);
      } },

      { name: 'the switches and the router reach each other in VLAN 1 across two switches', run: function (t) {
        var h = lab();
        t.ok(pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
        var table = last(h, 'SW2', 'show mac address-table');
        t.ok(table.indexOf('Gi0/1') !== -1, table);
      } },

      { name: 'moving the router port to another VLAN cuts it off from the management VLAN', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vlan 10\nexit\nint f0/1\nswitchport access vlan 10');
        t.ok(!pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
      } },

      { name: 'a trunk carries VLAN 1; removing VLAN 1 from it stops the traffic', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'int g0/1\nswitchport mode trunk');
        t.ok(pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
        config(h, 'SW1', 'int g0/1\nswitchport trunk allowed vlan remove 1');
        t.ok(!pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
      } },

      { name: 'show interfaces trunk: a dynamic auto neighbour follows a trunk port', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vlan 10\nexit\nint g0/1\nswitchport mode trunk\nswitchport trunk allowed vlan 1,10');
        var out = last(h, 'SW1', 'show interfaces trunk');
        t.ok(out.indexOf('Port        Mode             Encapsulation  Status        Native vlan\nGi0/1       on               802.1q         trunking      1\n') !== -1, out);
        t.ok(out.indexOf('Gi0/1       1,10\n') !== -1, out);
        t.ok(last(h, 'SW2', 'show interfaces trunk').indexOf('Gi0/1       auto             n-802.1q       trunking      1\n') !== -1);
        t.ok(last(h, 'SW2', 'show interfaces status').indexOf('trunk') !== -1);
      } },

      { name: 'two dynamic auto ports do not form a trunk', run: function (t) {
        t.equal(last(lab(), 'SW1', 'show interfaces trunk').indexOf('Gi0/1'), -1);
      } },

      { name: 'a native VLAN mismatch is logged and breaks untagged traffic', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'int g0/1\nswitchport mode trunk');
        config(h, 'SW2', 'vlan 99\nexit\nint g0/1\nswitchport mode trunk\nswitchport trunk native vlan 99');
        h.advance(60000);
        t.ok(h.screen('SW1').indexOf('%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0/1 (1), with SW2 GigabitEthernet0/1 (99).') !== -1, h.screen('SW1'));
        t.ok(!pings(h, 'R1', '192.168.1.3'), h.screen('R1'));
      } },

      { name: 'switchport lines appear in the running config and survive a reload, as does vlan.dat', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vlan 10\nname SALES\nexit\nint f0/2\nswitchport access vlan 10\nswitchport mode access');
        var out = last(h, 'SW1', 'show running-config');
        t.ok(out.indexOf('interface FastEthernet0/2\n switchport access vlan 10\n switchport mode access\n') !== -1, out);
        h.type('SW1', 'write memory\nreload\n\n');
        h.advance(10000);
        t.equal(h.device('SW1').running.interfaces['FastEthernet0/2'].switchport.accessVlan, 10);
        t.equal(h.device('SW1').flash.vlans[10].name, 'SALES');
      } },

      { name: 'built-in VLANs cannot be deleted, and routers have no switchport', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\nno vlan 1\n');
        t.ok(h.screen('SW1').indexOf('%Default VLAN 1 may not be deleted.') !== -1);
        h.type('R1', 'conf t\nint g0/0\nswitchport mode access\n');
        t.ok(h.screen('R1').indexOf('% Invalid input') !== -1, h.screen('R1'));
      } },

      { name: 'show interfaces switchport reports the administrative and operational mode', run: function (t) {
        var h = lab();
        var out = last(h, 'SW1', 'show interfaces g0/1 switchport');
        t.ok(out.indexOf('Administrative Mode: dynamic auto\nOperational Mode: static access\n') !== -1, out);
        config(h, 'SW2', 'int g0/1\nswitchport mode trunk');
        t.ok(last(h, 'SW1', 'show interfaces g0/1 switchport').indexOf('Operational Mode: trunk\n') !== -1);
      } },

      { name: 'nonegotiate needs a static mode and stops the neighbour from trunking', run: function (t) {
        var h = lab();
        h.type('SW2', 'conf t\nint g0/1\nswitchport nonegotiate\n');
        t.ok(h.screen('SW2').indexOf("Command rejected: Conflict between 'nonegotiate' and 'dynamic' status.") !== -1);
        h.type('SW2', 'switchport mode trunk\nswitchport nonegotiate\nend\n');
        h.advance(1000);
        t.equal(last(h, 'SW1', 'show interfaces trunk').indexOf('Gi0/1'), -1);
        t.ok(last(h, 'SW2', 'show running-config').indexOf(' switchport mode trunk\n switchport nonegotiate\n') !== -1);
      } },

      { name: 'two devices of one model have different MAC addresses', run: function (t) {
        var h = lab();
        var a = last(h, 'SW1', 'show interfaces f0/1').match(/address is ([0-9a-f.]+)/)[1];
        var b = last(h, 'SW2', 'show interfaces f0/1').match(/address is ([0-9a-f.]+)/)[1];
        t.ok(a !== b, a + ' vs ' + b);
      } }
    ]
  };
});
