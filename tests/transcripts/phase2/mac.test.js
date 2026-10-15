// tests/transcripts/phase2/mac.test.js — the switch's dynamic MAC address table (P2-09). [P2-09]
CT.define('tests/transcripts/phase2/mac.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  var HEADER = `          Mac Address Table
-------------------------------------------

Vlan    Mac Address       Type        Ports
----    -----------       --------    -----
`;

  // R1 Gi0/0 up, link settled, SW1 console at a privileged prompt.
  function linked() {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nno shutdown\nend\n');
    h.type('SW1', 'enable\nterminal length 0\n');
    h.advance(1000);
    return h;
  }

  function r1Mac(h) {
    h.type('R1', 'show interfaces g0/0 | include address is\n');
    return /address is ([0-9a-f.]+)/.exec(h.screen('R1').split('include address is').pop())[1];
  }

  return {
    suite: 'phase2-mac',
    env: 'any',
    cases: [
      { name: 'once the link is up SW1 has one DYNAMIC entry for R1\'s Gi0/0 on Fa0/1', run: function (t) {
        var h = linked();
        var mac = r1Mac(h);
        h.type('SW1', 'show mac address-table\n');
        t.screen(h.screen('SW1'), `
Switch#show mac address-table
${HEADER}
   1    ${mac}    DYNAMIC     Fa0/1
Switch#`, { match: 'tail' });
      } },

      { name: '"clear mac address-table dynamic" empties it and the next CDP tick brings it back', run: function (t) {
        var h = linked();
        h.type('SW1', 'clear mac address-table dynamic\nshow mac address-table\n');
        t.screen(h.screen('SW1'), `
Switch#show mac address-table
${HEADER}
Switch#`, { match: 'tail' });
        h.advance(60000);
        h.type('SW1', 'show mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('DYNAMIC     Fa0/1') !== -1, 'entry is back');
      } },

      { name: 'filtering by interface and by address', run: function (t) {
        var h = linked();
        var mac = r1Mac(h);
        h.type('SW1', 'show mac address-table interface f0/2\n');
        t.screen(h.screen('SW1'), `
Switch#show mac address-table interface f0/2
${HEADER}
Switch#`, { match: 'tail' });
        h.type('SW1', 'show mac address-table address ' + mac + '\n');
        t.ok(h.screen('SW1').split('address ' + mac).pop().indexOf('   1    ' + mac + '    DYNAMIC     Fa0/1') !== -1);
        h.type('SW1', 'show mac address-table interface f0/1\n');
        t.ok(h.screen('SW1').split('interface f0/1').pop().indexOf('DYNAMIC     Fa0/1') !== -1);
      } },

      { name: 'clearing one address or one interface removes just that', run: function (t) {
        var h = linked();
        var mac = r1Mac(h);
        h.type('SW1', 'clear mac address-table dynamic interface f0/2\nshow mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('Fa0/1') !== -1, 'other interface untouched');
        h.type('SW1', 'clear mac address-table dynamic address ' + mac + '\nshow mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('Fa0/1') === -1);
      } },

      { name: 'with CDP off on R1 nothing relearns it and the entry ages out after 300 s', run: function (t) {
        var h = linked();
        h.type('R1', 'conf t\nint g0/0\nno cdp enable\nend\n');
        h.advance(299000);
        h.type('SW1', 'show mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('Fa0/1') !== -1, 'still there at 299 s');
        h.advance(2000);
        h.type('SW1', 'show mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('Fa0/1') === -1, 'gone after 300 s');
      } },

      { name: 'a ping teaches the switch the MAC even with CDP off', run: function (t) {
        var h = linked();
        h.type('SW1', 'conf t\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shutdown\nend\n');
        h.type('R1', 'conf t\nint g0/0\nip address 192.168.1.1 255.255.255.0\nno cdp enable\nend\n');
        h.advance(1000);
        h.type('SW1', 'clear mac address-table dynamic\n');
        h.type('R1', 'ping 192.168.1.2\n');
        h.advance(300);
        h.type('SW1', 'show mac address-table\n');
        t.ok(h.screen('SW1').split('show mac address-table').pop().indexOf('DYNAMIC     Fa0/1') !== -1);
      } },

      { name: 'the command is not offered on a router', run: function (t) {
        var h = harness.create({ preset: 'r1-only' });
        h.open('R1');
        h.type('R1', 'enable\nshow mac address-table\n');
        t.ok(h.screen('R1').indexOf('Invalid input') !== -1 || h.screen('R1').indexOf('not implemented') !== -1);
        t.ok(h.screen('R1').indexOf('Mac Address Table') === -1);
      } }
    ]
  };
});
