// tests/transcripts/phase4/hsrp.test.js — HSRP election, preemption, tracking, virtual MACs and failover. [P4-14]
CT.define('tests/transcripts/phase4/hsrp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1 .1 and R2 .2 are the gateways (virtual 10.0.0.254, anycast 8.8.8.8 behind both); R3 .3 is a host with a default route to the virtual address.
  function lab(r1, r2) {
    var h = harness.create({ preset: 'ospf-lan' });
    ['R1', 'R2', 'R3', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface loopback 8\nip address 8.8.8.8 255.255.255.255\ninterface g0/0\nip address 10.0.0.1 255.255.255.0\nno shutdown\n' + r1);
    config(h, 'R2', 'interface loopback 8\nip address 8.8.8.8 255.255.255.255\ninterface g0/0\nip address 10.0.0.2 255.255.255.0\nno shutdown\n' + r2);
    config(h, 'R3', 'interface g0/0\nip address 10.0.0.3 255.255.255.0\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.0.0.254');
    h.advance(15000);
    return h;
  }

  var R1 = 'standby 1 ip 10.0.0.254\nstandby 1 priority 110\nstandby 1 preempt';
  var R2 = 'standby 1 ip 10.0.0.254';

  function ping(t, h, from, target, ok) {
    h.type(from, 'ping ' + target + '\n'); h.advance(4000);
    var out = h.screen(from).split('ping ' + target).pop();
    t.ok(ok ? out.indexOf('!!!!') !== -1 : out.indexOf('Success rate is 0 percent') !== -1, out);
  }

  return {
    suite: 'phase4-hsrp',
    env: 'any',
    cases: [
      { name: 'the higher priority router becomes active, the other standby, with IOS state messages', run: function (t) {
        var h = lab('interface g0/0\n' + R1, 'interface g0/0\n' + R2);
        var b1 = last(h, 'R1', 'show standby brief');
        t.ok(/Gi0\/0\s+1\s+110 P Active\s+local\s+10\.0\.0\.2\s+10\.0\.0\.254/.test(b1), b1);
        t.ok(/Gi0\/0\s+1\s+100\s+Standby\s+10\.0\.0\.1\s+local\s+10\.0\.0\.254/.test(last(h, 'R2', 'show standby brief')), h.screen('R2'));
        t.ok(h.screen('R1').indexOf('%HSRP-5-STATECHANGE: GigabitEthernet0/0 Grp 1 state Standby -> Active') !== -1, h.screen('R1'));
        var d = last(h, 'R1', 'show standby');
        t.ok(/State is Active/.test(d) && /Virtual IP address is 10\.0\.0\.254/.test(d) && /Active virtual MAC address is 0000\.0c07\.ac01/.test(d) && /Preemption enabled/.test(d) &&
          /Active router is local/.test(d) && /Standby router is 10\.0\.0\.2, priority 100/.test(d) && /Priority 110 \(configured 110\)/.test(d), d);
        var d2 = last(h, 'R2', 'show standby');
        t.ok(/State is Standby/.test(d2) && /Active router is 10\.0\.0\.1, priority 110/.test(d2) && /Standby router is local/.test(d2), d2);
      } },
      { name: 'the virtual address answers with the virtual MAC and carries traffic for the hosts', run: function (t) {
        var h = lab('interface g0/0\n' + R1, 'interface g0/0\n' + R2);
        ping(t, h, 'R3', '10.0.0.254', true);
        ping(t, h, 'R3', '8.8.8.8', true);
        t.ok(/10\.0\.0\.254\s+\d+\s+0000\.0c07\.ac01/.test(last(h, 'R3', 'show ip arp')), h.screen('R3'));
      } },
      { name: 'failover: the standby takes over, and the original returns with preempt', run: function (t) {
        var h = lab('interface g0/0\n' + R1 + '\nstandby 1 preempt delay minimum 5', 'interface g0/0\n' + R2 + '\nstandby 1 preempt');
        config(h, 'R1', 'interface g0/0\nshutdown');
        h.advance(2000);
        t.ok(/State is Active/.test(last(h, 'R2', 'show standby')), h.screen('R2'));
        t.ok(h.screen('R2').indexOf('state Standby -> Active') !== -1);
        ping(t, h, 'R3', '8.8.8.8', true);
        config(h, 'R1', 'interface g0/0\nno shutdown');
        h.advance(30000);
        t.ok(/State is Active/.test(last(h, 'R1', 'show standby')), h.screen('R1'));
        t.ok(/State is Standby/.test(last(h, 'R2', 'show standby')));
      } },
      { name: 'without preempt a better router waits; with preempt it takes over', run: function (t) {
        var h = lab('interface g0/0\n' + R2, 'interface g0/0\n' + R2);
        // R1 came up first and keeps the active role while the priorities are equal
        t.ok(/State is Active/.test(last(h, 'R1', 'show standby')), h.screen('R1'));
        config(h, 'R2', 'interface g0/0\nstandby 1 priority 200');
        h.advance(15000);
        t.ok(/State is Standby/.test(last(h, 'R2', 'show standby')), 'no preempt: stays standby');
        config(h, 'R2', 'interface g0/0\nstandby 1 preempt');
        h.advance(2000);
        t.ok(/State is Active/.test(last(h, 'R2', 'show standby')), h.screen('R2'));
        t.ok(/State is Standby/.test(last(h, 'R1', 'show standby')));
      } },
      { name: 'interface tracking lowers the priority and hands the group over', run: function (t) {
        var h = lab('track 1 interface loopback 8 line-protocol\ninterface g0/0\n' + R1 + '\nstandby 1 track 1 decrement 20', 'interface g0/0\n' + R2 + '\nstandby 1 preempt');
        t.ok(/State is Active/.test(last(h, 'R1', 'show standby')), h.screen('R1'));
        config(h, 'R1', 'interface loopback 8\nshutdown');
        h.advance(2000);
        var d = last(h, 'R1', 'show standby');
        t.ok(/Priority 90 \(configured 110\)/.test(d) && /Track object 1 state Down decrement 20/.test(d) && /State is Standby/.test(d), d);
        t.ok(/State is Active/.test(last(h, 'R2', 'show standby')));
        t.ok(/Track 1\s+Interface Loopback8 line-protocol\s+Line protocol is Down/.test(last(h, 'R1', 'show track').replace(/\n\s*/g, ' ').replace(/Track 1 /, 'Track 1\n')) || /Line protocol is Down/.test(h.screen('R1')));
      } },
      { name: 'version 2 uses the 0000.0c9f.fXXX virtual MAC and the configuration round-trips', run: function (t) {
        var h = lab('interface g0/0\nstandby version 2\nstandby 1 ip 10.0.0.254\nstandby 1 timers 1 4\nstandby 1 priority 120\nstandby 1 preempt delay minimum 30\nstandby 1 name WEB\nstandby 1 authentication secret',
          'interface g0/0\nstandby version 2\nstandby 1 ip 10.0.0.254');
        var d = last(h, 'R1', 'show standby');
        t.ok(/Group 1 \(version 2\)/.test(d) && /Active virtual MAC address is 0000\.0c9f\.f001/.test(d) && /Hello time 1 sec, hold time 4 sec/.test(d) && /Preemption enabled, delay min 30 secs/.test(d) &&
          /Group name is "WEB"/.test(d) && /Authentication text "secret"/.test(d), d);
        var run = last(h, 'R1', 'show running-config');
        t.ok(/ standby version 2\n standby 1 ip 10\.0\.0\.254\n standby 1 authentication secret\n standby 1 timers 1 4\n standby 1 priority 120\n standby 1 preempt delay minimum 30\n standby 1 name WEB/.test(run), run);
        h.type('R1', 'conf t\ninterface g0/0\nstandby version 1\nstandby 300 ip 10.0.0.1\n');
        t.ok(h.screen('R1').indexOf('% Group number out of range for HSRP version 1') !== -1, h.screen('R1'));
      } }
    ]
  };
});