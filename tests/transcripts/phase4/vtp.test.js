// tests/transcripts/phase4/vtp.test.js — VTP modes, domain/password matching, revision rules and relaying. [P4-18]
CT.define('tests/transcripts/phase4/vtp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  // SW1 — SW2 — SW3, every link a trunk.
  function lab() {
    var h = harness.create({ preset: 'vtp-chain' });
    ['SW1', 'SW2', 'SW3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'interface g0/1\nswitchport mode trunk');
    config(h, 'SW2', 'interface range g0/1 - 2\nswitchport mode trunk');
    config(h, 'SW3', 'interface g0/1\nswitchport mode trunk');
    h.advance(15000);
    return h;
  }

  function revision(text) { return Number(/Configuration Revision\s+:\s+(\d+)/.exec(text)[1]); }
  function digest(text) { return /MD5 digest\s+:\s+((?:0x[0-9A-F]{2}\s+){16})/.exec(text.replace(/\n\s+/g, ' '))[1].replace(/\s+/g, ' '); }
  function vlans(h, role) { return last(h, role, 'show vlan brief'); }

  return {
    suite: 'phase4-vtp',
    env: 'any',
    cases: [
      { name: 'a fresh switch is a server with no domain and revision 0', run: function (t) {
        var h = lab();
        var s = last(h, 'SW1', 'show vtp status');
        t.ok(s.indexOf('VTP Operating Mode                : Server') !== -1 && /VTP Domain Name\s+:\s*\n/.test(s), s);
        t.ok(revision(s) === 0 && s.indexOf('Number of existing VLANs          : 5') !== -1, s);
        t.ok(s.indexOf('VTP version running             : 1') !== -1 && s.indexOf('VTP Pruning Mode                : Disabled') !== -1, s);
      } },
      { name: 'the server floods VLANs; clients adopt the domain and the database', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp mode client');
        config(h, 'SW3', 'vtp mode client');
        h.type('SW1', 'conf t\nvtp domain CCNA\n');
        t.ok(h.screen('SW1').indexOf('Changing VTP domain name from NULL to CCNA') !== -1, h.screen('SW1'));
        h.type('SW1', 'vlan 10\nname SALES\nvlan 20\nname HR\nend\n');
        h.advance(2000);
        var s1 = last(h, 'SW1', 'show vtp status');
        var s3 = last(h, 'SW3', 'show vtp status');
        t.ok(revision(s1) === 4, s1);
        t.ok(revision(s3) === 4 && s3.indexOf('VTP Domain Name                 : CCNA') !== -1 && s3.indexOf('VTP Operating Mode                : Client') !== -1, s3);
        t.ok(digest(s1) === digest(s3), digest(s1) + ' vs ' + digest(s3));
        var v = vlans(h, 'SW3');
        t.ok(/10\s+SALES\s+active/.test(v) && /20\s+HR\s+active/.test(v), v);
      } },
      { name: 'a client may not create, rename or delete VLANs', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp mode client');
        h.type('SW2', 'conf t\nvlan 30\n');
        t.ok(h.screen('SW2').indexOf('VTP VLAN configuration not allowed when device is in CLIENT mode.') !== -1, h.screen('SW2'));
        t.ok(!/\n30\s+VLAN0030/.test(vlans(h, 'SW2')), 'vlan 30 must not exist');
        h.type('SW2', 'end\n');
      } },
      { name: 'a transparent switch keeps its own VLANs, relays and never bumps the revision', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp mode transparent');
        config(h, 'SW3', 'vtp mode client');
        config(h, 'SW1', 'vtp domain LAB\nvlan 10');
        var s3 = last(h, 'SW3', 'show vtp status');
        t.ok(s3.indexOf('VTP Domain Name                 : LAB') !== -1 && /10\s+VLAN0010\s+active/.test(vlans(h, 'SW3')), s3);
        t.ok(!/10\s+VLAN0010/.test(vlans(h, 'SW2')), 'SW2 must not adopt the database');
        config(h, 'SW2', 'vlan 99');
        var s2 = last(h, 'SW2', 'show vtp status');
        t.ok(revision(s2) === 0 && s2.indexOf('VTP Operating Mode                : Transparent') !== -1 && /99\s+VLAN0099/.test(vlans(h, 'SW2')), s2);
        t.ok(!/99\s+VLAN0099/.test(vlans(h, 'SW3')), 'transparent VLANs stay local');
      } },
      { name: 'a password mismatch stops synchronisation until both match', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp mode client\nvtp domain LAB');
        config(h, 'SW1', 'vtp domain LAB\nvtp password cisco\nvlan 10');
        t.ok(!/10\s+VLAN0010/.test(vlans(h, 'SW2')), 'no sync with a different password');
        h.type('SW2', 'conf t\nvtp password cisco\n');
        t.ok(h.screen('SW2').indexOf('Setting device VLAN database password to cisco') !== -1, h.screen('SW2'));
        h.type('SW2', 'end\n');
        config(h, 'SW1', 'vlan 11');
        t.ok(/10\s+VLAN0010/.test(vlans(h, 'SW2')) && /11\s+VLAN0011/.test(vlans(h, 'SW2')), vlans(h, 'SW2'));
        t.ok(last(h, 'SW2', 'show vtp password').indexOf('VTP Password: cisco') !== -1, 'password shown');
      } },
      { name: 'a different domain is ignored', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp domain OTHER');
        config(h, 'SW1', 'vtp domain LAB\nvlan 10');
        t.ok(!/10\s+VLAN0010/.test(vlans(h, 'SW2')), 'domains differ');
      } },
      { name: 'the higher revision wins, even from a switch that joins later', run: function (t) {
        var h = lab();
        config(h, 'SW3', 'interface g0/1\nshutdown');
        config(h, 'SW1', 'vtp domain LAB\nvlan 10\nvlan 20\nvlan 30');
        config(h, 'SW2', 'vtp mode client');
        t.ok(/30\s+VLAN0030/.test(vlans(h, 'SW2')), 'SW2 learned the first database');
        config(h, 'SW3', 'vtp domain LAB\nvlan 50\nvlan 51\nvlan 52\nvlan 53');
        config(h, 'SW3', 'interface g0/1\nno shutdown');
        h.advance(15000);
        var v1 = vlans(h, 'SW1');
        t.ok(/53\s+VLAN0053/.test(v1) && !/10\s+VLAN0010/.test(v1), v1);
        t.ok(revision(last(h, 'SW1', 'show vtp status')) === 4, 'SW1 took revision 4');
      } },
      { name: 'domain change and transparent mode reset the revision', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vtp domain LAB\nvlan 10');
        t.ok(revision(last(h, 'SW1', 'show vtp status')) === 1, 'bumped by the vlan');
        config(h, 'SW1', 'vtp domain LAB2');
        t.ok(revision(last(h, 'SW1', 'show vtp status')) === 0, 'domain change resets');
        config(h, 'SW1', 'vlan 11');
        config(h, 'SW1', 'vtp mode transparent');
        t.ok(revision(last(h, 'SW1', 'show vtp status')) === 0, 'transparent resets');
      } },
      { name: 'mode off does not relay; messages for repeated settings', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'vtp mode off');
        config(h, 'SW3', 'vtp mode client');
        config(h, 'SW1', 'vtp domain LAB\nvlan 10');
        t.ok(!/10\s+VLAN0010/.test(vlans(h, 'SW3')), 'off blocks the update');
        h.type('SW2', 'conf t\nvtp mode off\n');
        t.ok(h.screen('SW2').indexOf('Device mode already VTP OFF.') !== -1, h.screen('SW2'));
        h.type('SW2', 'vtp mode server\n');
        t.ok(h.screen('SW2').indexOf('Setting device to VTP SERVER mode.') !== -1, h.screen('SW2'));
        h.type('SW2', 'end\n');
      } },
      { name: 'version and pruning show up in the status', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vtp version 2\nvtp pruning');
        var s = last(h, 'SW1', 'show vtp status');
        t.ok(s.indexOf('VTP version running             : 2') !== -1 && s.indexOf('VTP Pruning Mode                : Enabled') !== -1, s);
      } }
    ]
  };
});