// tests/transcripts/phase4/etherchannel.test.js — bundling, Port-channel interfaces, spanning tree and traffic over a bundle. [P4-07]
CT.define('tests/transcripts/phase4/etherchannel.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function lab(modeA, modeB) {
    var h = harness.create({ preset: 'campus-redundant' });
    ['SW1', 'SW2'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    config(h, 'SW1', 'interface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shut');
    config(h, 'SW2', 'interface vlan 1\nip address 192.168.1.3 255.255.255.0\nno shut');
    if (modeA) config(h, 'SW1', 'interface range g0/1 - 2\nchannel-group 1 mode ' + modeA);
    if (modeB) config(h, 'SW2', 'interface range g0/1 - 2\nchannel-group 1 mode ' + modeB);
    h.advance(5000);
    return h;
  }

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function pings(h) {
    h.type('SW1', 'ping 192.168.1.3\n');
    h.advance(1000);
    h.type('SW1', 'ping 192.168.1.3\n');
    h.advance(1000);
    return h.screen('SW1').split('ping 192.168.1.3').pop().indexOf('!!!!!') !== -1;
  }

  return {
    suite: 'phase4-etherchannel',
    env: 'any',
    cases: [
      { name: 'LACP active with passive bundles both ports and says so', run: function (t) {
        var h = lab('active', 'passive');
        var out = last(h, 'SW1', 'show etherchannel summary');
        t.ok(out.indexOf('Number of channel-groups in use: 1\nNumber of aggregators:           1\n') !== -1, out);
        t.ok(out.indexOf('1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)\n') !== -1, out);
        t.ok(last(h, 'SW2', 'show etherchannel summary').indexOf('1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)\n') !== -1);
        t.ok(h.screen('SW1').indexOf('Creating a port-channel interface Port-channel 1') !== -1);
        t.ok(/Port-channel1\s+unassigned\s+YES unset\s+up\s+up/.test(last(h, 'SW1', 'show ip interface brief')));
      } },

      { name: 'two passive ends, mixed protocols and on-with-LACP do not bundle', run: function (t) {
        t.ok(lab('passive', 'passive').device('SW1').running.interfaces['Port-channel1'] !== undefined);
        var h = lab('passive', 'passive');
        t.ok(last(h, 'SW1', 'show etherchannel summary').indexOf('Po1(SD)         LACP      Gi0/1(I)    Gi0/2(I)') !== -1);
        t.ok(last(lab('desirable', 'active'), 'SW1', 'show etherchannel summary').indexOf('Po1(SD)         PAgP') !== -1);
        t.ok(last(lab('auto', 'desirable'), 'SW1', 'show etherchannel summary').indexOf('Po1(SU)         PAgP      Gi0/1(P)    Gi0/2(P)') !== -1);
      } },

      { name: 'a bundle is one spanning tree port with the combined cost, and carries traffic', run: function (t) {
        var h = lab('active', 'active');
        var out = last(h, 'SW2', 'show spanning-tree');
        t.ok(/^Po1\s+Root FWD 3\s+128\.64\s+P2p$/m.test(out), out);
        t.equal(out.indexOf('Gi0/'), -1);
        t.ok(pings(h), h.screen('SW1'));
        t.ok(last(h, 'SW1', 'show mac address-table').indexOf('Po1') !== -1);
      } },

      { name: 'Port-channel settings reach the members and show in the running config', run: function (t) {
        var h = lab('active', 'active');
        config(h, 'SW1', 'interface port-channel 1\nswitchport mode trunk\nswitchport trunk allowed vlan 1,10');
        var out = last(h, 'SW1', 'show running-config');
        t.ok(out.indexOf('interface Port-channel1\n switchport trunk allowed vlan 1,10\n switchport mode trunk\n!\ninterface FastEthernet0/1') !== -1, out);
        t.ok(out.indexOf('interface GigabitEthernet0/1\n switchport trunk allowed vlan 1,10\n switchport mode trunk\n channel-group 1 mode active\n') !== -1, out);
        var trunk = last(h, 'SW1', 'show interfaces trunk');
        t.ok(trunk.indexOf('Po1         on') !== -1 && trunk.indexOf('Gi0/1 ') === -1, trunk);
        var pc = last(h, 'SW1', 'show interfaces port-channel 1');
        t.ok(pc.indexOf('Members in this channel: Gi0/1 Gi0/2') !== -1, pc);
        var status = last(h, 'SW1', 'show interfaces status');
        t.ok(/^Po1\s+connected\s+trunk\s+a-full\s+a-2000/m.test(status), status);
      } },

      { name: 'the Port-channel survives a reload; removing the last member removes it', run: function (t) {
        var h = lab('active', 'active');
        h.type('SW1', 'write memory\nreload\n\n');
        h.advance(20000);
        t.equal(h.device('SW1').running.interfaces['GigabitEthernet0/2'].channel.mode, 'active');
        t.ok(h.device('SW1').running.interfaces['Port-channel1'] !== undefined);
        h.type('SW1', '\nenable\nconf t\ninterface range g0/1 - 2\nno channel-group\nend\n');
        t.equal(h.device('SW1').running.interfaces['Port-channel1'], undefined);
      } }
    ]
  };
});
