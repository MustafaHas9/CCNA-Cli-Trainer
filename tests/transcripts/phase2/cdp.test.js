// tests/transcripts/phase2/cdp.test.js — CDP neighbours, on/off switches, detail output and mismatch logs (P2-07). [P2-07]
CT.define('tests/transcripts/phase2/cdp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  var CODES = `Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge
                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone
Device ID    Local Intrfce   Holdtme    Capability   Platform    Port ID`;

  // R1 Gi0/0 up, SW1 renamed, 17 s of CDP time since the line protocol came up.
  function linked() {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nno shutdown\nend\n');
    h.type('SW1', 'enable\nterminal length 0\nconf t\nhostname SW1\nend\n');
    h.advance(1000);
    h.advance(17000);
    return h;
  }

  return {
    suite: 'phase2-cdp',
    env: 'any',
    cases: [
      { name: 'R1 sees SW1 with holdtime 163, platform 2960 and port Fas 0/1', run: function (t) {
        var h = linked();
        h.type('R1', 'show cdp neighbors\n');
        t.screen(h.screen('R1'), `
Router#show cdp neighbors
${CODES}
SW1          Gig 0/0          163            S       2960        Fas 0/1
Router#`, { match: 'tail' });
      } },

      { name: 'SW1 sees the router: Fas 0/1, capability R, platform C2900, Gig 0/0', run: function (t) {
        var h = linked();
        h.type('SW1', 'show cdp neighbors\n');
        t.screen(h.screen('SW1'), `
SW1#show cdp neighbors
${CODES}
Router       Fas 0/1          163            R       C2900       Gig 0/0
SW1#`, { match: 'tail' });
      } },

      { name: 'the holdtime counts down and refreshes every 60 seconds', run: function (t) {
        var h = linked();
        h.advance(20000);
        h.type('R1', 'show cdp neighbors\n');
        t.ok(h.screen('R1').indexOf('SW1          Gig 0/0          143 ') !== -1, '37 s after the link: 143');
        h.advance(30000);
        h.type('R1', 'show cdp neighbors\n');
        t.ok(h.screen('R1').indexOf('SW1          Gig 0/0          173 ') !== -1, '67 s after the link: 173');
      } },

      { name: 'there is no neighbour before the line protocol is up', run: function (t) {
        var h = harness.create({ preset: 'r1-sw1' });
        h.open('R1');
        h.type('R1', 'enable\nconf t\nint g0/0\nno shutdown\nend\nshow cdp neighbors\n');
        t.screen(h.screen('R1'), `
Router#show cdp neighbors
${CODES}
Router#`, { match: 'tail' });
      } },

      { name: '"no cdp run" on SW1 empties R1\'s table; SW1 reports CDP is not enabled', run: function (t) {
        var h = linked();
        h.type('SW1', 'conf t\nno cdp run\nend\nshow cdp neighbors\n');
        t.ok(h.screen('SW1').indexOf('% CDP is not enabled') !== -1);
        h.type('R1', 'show cdp neighbors\n');
        t.screen(h.screen('R1'), `
Router#show cdp neighbors
${CODES}
Router#`, { match: 'tail' });
      } },

      { name: '"no cdp enable" on R1 Gi0/0 empties both tables, and shows in the running config', run: function (t) {
        var h = linked();
        h.type('R1', 'conf t\nint g0/0\nno cdp enable\nend\nshow cdp neighbors\nshow running-config | include cdp\n');
        t.ok(h.screen('R1').indexOf('SW1          Gig') === -1);
        t.ok(h.screen('R1').indexOf(' no cdp enable') !== -1);
        h.type('SW1', 'show cdp neighbors\n');
        t.ok(h.screen('SW1').indexOf('Router       Fas') === -1);
      } },

      { name: '"no cdp run" shows after the hostname block of the running config', run: function (t) {
        var h = harness.create({ preset: 'sw1-only' });
        h.open('SW1');
        h.type('SW1', 'enable\nterminal length 0\nconf t\nno cdp run\nend\nshow running-config\n');
        t.ok(h.screen('SW1').indexOf('hostname Switch\nno cdp run\n!') !== -1);
      } },

      { name: 'show cdp prints the global timers', run: function (t) {
        var h = linked();
        h.type('R1', 'show cdp\n');
        t.screen(h.screen('R1'), `
Router#show cdp
Global CDP information:
    Sending CDP packets every 60 seconds
    Sending a holdtime value of 180 seconds
    Sending CDPv2 advertisements is enabled
Router#`, { match: 'tail' });
      } },

      { name: 'show cdp neighbors detail lists the neighbour, its address, version and duplex', run: function (t) {
        var h = linked();
        h.type('SW1', 'conf t\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nend\n');
        h.type('R1', 'show cdp neighbors detail\n');
        t.screen(h.screen('R1'), `
Router#show cdp neighbors detail
-------------------------
Device ID: SW1
Entry address(es):
  IP address : 192.168.1.2
Platform: cisco 2960, Capabilities: Switch
Interface: GigabitEthernet0/0, Port ID (outgoing port): FastEthernet0/1
Holdtime: 163

Version :
Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE4, RELEASE SOFTWARE (fc1)
Technical Support: http://www.cisco.com/techsupport
Copyright (c) 1986-2013 by Cisco Systems, Inc.
Compiled Wed 26-Jun-13 02:49 by mnguyen

advertisement version: 2
Duplex: full

Router#`, { match: 'tail' });
      } },

      { name: 'a duplex mismatch logs %CDP-4-DUPLEX_MISMATCH on each end every 60 seconds', run: function (t) {
        var h = harness.create({ preset: 'r1-sw1' });
        h.open('R1');
        h.open('SW1');
        h.type('R1', 'enable\nconf t\nhostname R1\nint g0/0\nspeed 100\nduplex full\nno shutdown\nend\n');
        h.type('SW1', 'enable\nconf t\nhostname SW1\nend\n');
        h.advance(1000);
        h.advance(60000);
        t.ok(h.screen('SW1').indexOf('%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on FastEthernet0/1 (half duplex), with R1 GigabitEthernet0/0 (full duplex).') !== -1, 'half-duplex end');
        t.ok(h.screen('R1').indexOf('%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on GigabitEthernet0/0 (not half duplex), with SW1 FastEthernet0/1 (half duplex).') !== -1, 'full-duplex end');
        var count = h.screen('SW1').split('DUPLEX_MISMATCH').length - 1;
        h.advance(60000);
        t.equal(h.screen('SW1').split('DUPLEX_MISMATCH').length - 1, count + 1, 'one more a minute later');
      } }
    ]
  };
});
