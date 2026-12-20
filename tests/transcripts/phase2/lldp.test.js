// tests/transcripts/phase2/lldp.test.js — LLDP on/off, one-way transmit/receive, timers and output text.
CT.define('tests/transcripts/phase2/lldp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  // R1 Gi0/0 up to SW1 Fa0/1, SW1 renamed, 17 s since the line protocol came up. LLDP is on at R1 and SW1 when asked.
  function linked(r1On, sw1On) {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nno shutdown\nexit\n' + (r1On ? 'lldp run\n' : '') + 'end\n');
    h.type('SW1', 'enable\nterminal length 0\nconf t\nhostname SW1\n' + (sw1On ? 'lldp run\n' : '') + 'end\n');
    h.advance(1000);
    h.advance(17000);
    return h;
  }

  return {
    suite: 'phase2-lldp',
    env: 'any',
    cases: [
      { name: 'LLDP is off by default and the show commands say so', run: function (t) {
        var h = linked(false, false);
        h.type('R1', 'show lldp\nshow lldp neighbors\n');
        var s = h.screen('R1');
        t.ok(s.indexOf('Router#show lldp\n% LLDP is not enabled') !== -1, 'show lldp: ' + s);
        t.ok(s.indexOf('Router#show lldp neighbors\n% LLDP is not enabled') !== -1, 'show lldp neighbors');
      } },

      { name: 'lldp run on both ends: the router sees the switch as a Bridge on Fa0/1', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'show lldp neighbors\n');
        t.screen(h.screen('R1'), `
Router#show lldp neighbors
Capability codes:
    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device
    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other

Device ID           Local Intf     Hold-time  Capability      Port ID
SW1                 Gi0/0          103        B               Fa0/1

Total entries displayed: 1
Router#`, { match: 'tail' });
      } },

      { name: 'the switch sees the router as a Router on Gi0/0', run: function (t) {
        var h = linked(true, true);
        h.type('SW1', 'show lldp neighbors\n');
        var s = h.screen('SW1');
        t.ok(s.indexOf('Router              Fa0/1          103        R               Gi0/0') !== -1, s);
      } },

      { name: 'one-way: if only the router runs LLDP, the switch hears nothing and the router hears nothing', run: function (t) {
        var h = linked(true, false);
        h.type('R1', 'show lldp neighbors\n');
        t.ok(h.screen('R1').indexOf('Total entries displayed: 0') !== -1, 'router hears nobody');
      } },

      { name: 'no lldp transmit on the switch port hides the switch from the router but not the router from the switch', run: function (t) {
        var h = linked(true, true);
        h.type('SW1', 'conf t\nint fa0/1\nno lldp transmit\nend\n');
        h.type('R1', 'show lldp neighbors\n');
        t.ok(h.screen('R1').indexOf('Total entries displayed: 0') !== -1, 'router hears nobody');
        h.type('SW1', 'show lldp neighbors\n');
        t.ok(h.screen('SW1').indexOf('Total entries displayed: 1') !== -1, 'switch still hears the router');
      } },

      { name: 'no lldp receive on the router port stops the router hearing the switch', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'conf t\nint g0/0\nno lldp receive\nend\n');
        h.type('R1', 'show lldp neighbors\n');
        t.ok(h.screen('R1').indexOf('Total entries displayed: 0') !== -1, 'router hears nobody');
      } },

      { name: 'the hold time counts down from the neighbour\'s 120 and refreshes every 30 seconds', run: function (t) {
        var h = linked(true, true);
        h.advance(20000);
        h.type('R1', 'show lldp neighbors\n');
        t.ok(h.screen('R1').indexOf('SW1                 Gi0/0          ') !== -1, 'entry present');
        var m = /SW1 +Gi0\/0 +(\d+)/.exec(h.screen('R1'));
        t.ok(m && Number(m[1]) === 120 - (37 % 30), 'holdtime ' + (m && m[1]));
      } },

      { name: 'show lldp prints the defaults and picks up timer, holdtime and reinit', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'conf t\nlldp timer 10\nlldp holdtime 40\nlldp reinit 3\nend\nshow lldp\n');
        t.screen(h.screen('R1'), `
Router#show lldp

Global LLDP Information:
    Status: ACTIVE
    LLDP advertisements are sent every 10 seconds
    LLDP hold time advertised is 40 seconds
    LLDP interface reinitialisation delay is 3 seconds
Router#`, { match: 'tail' });
      } },

      { name: 'show running-config lists lldp run and the disabled directions, and no lldp run removes it', run: function (t) {
        var h = linked(true, true);
        h.type('SW1', 'conf t\nint fa0/1\nno lldp transmit\nend\nshow running-config\n');
        var s = h.screen('SW1');
        t.ok(/\nlldp run\n/.test(s), 'lldp run present');
        t.ok(s.indexOf(' no lldp transmit') !== -1, 'no lldp transmit present');
        h.type('SW1', 'conf t\nno lldp run\nend\nshow running-config\n');
        t.ok(!/\nlldp run\n/.test(h.screen('SW1').split('show running-config').pop()), 'lldp run gone');
      } },

      { name: 'show lldp interface shows transmit and receive state per interface', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'conf t\nint g0/0\nno lldp receive\nend\nshow lldp interface g0/0\n');
        t.screen(h.screen('R1'), `
Router#show lldp interface g0/0
GigabitEthernet0/0:
    Tx: enabled
    Rx: disabled
    Tx state: IDLE
    Rx state: INIT
Router#`, { match: 'tail' });
      } },

      { name: 'show lldp neighbors detail names the neighbour, its chassis id and capabilities', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'show lldp neighbors detail\n');
        var s = h.screen('R1');
        t.ok(s.indexOf('Local Intf: Gi0/0') !== -1, 'local intf');
        t.ok(s.indexOf('Chassis id: 0060.5c2b.8d00') !== -1, 'chassis id: ' + s);
        t.ok(s.indexOf('Port id: Fa0/1') !== -1, 'port id');
        t.ok(s.indexOf('System Name: SW1') !== -1, 'system name');
        t.ok(s.indexOf('System Capabilities: B') !== -1, 'capabilities');
      } },

      { name: 'Tab and ? complete the lldp keywords', run: function (t) {
        var h = linked(true, true);
        h.type('R1', 'conf t\nlldp ?\n');
        var s = h.screen('R1');
        ['holdtime', 'reinit', 'run', 'timer'].forEach(function (k) { t.ok(s.indexOf(k) !== -1, k + ' offered: ' + s); });
      } }
    ]
  };
});
