// tests/transcripts/phase4/sandbox-3560.test.js - the sandbox lab's SW1 is a multilayer 3560 while SW2 stays a 2960. [P4-30]
CT.define('tests/transcripts/phase4/sandbox-3560.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function last(h, role, command) { h.type(role, command + '\n'); h.advance(500); return h.screen(role).split('#' + command).pop(); }

  return {
    suite: 'phase4-sandbox-3560',
    env: 'any',
    cases: [
      { name: 'SW1 routes (SVIs, ip routing) and SW2 does not', run: function (t) {
        var h = harness.create({ preset: 'lab-full' });
        h.open('SW1'); h.open('SW2');
        h.type('SW1', 'enable\nconf t\nip routing\ninterface vlan 1\nip address 10.9.9.1 255.255.255.0\nno shutdown\nend\n');
        t.ok(!/% (Invalid|Trainer)/.test(h.screen('SW1')), h.screen('SW1'));
        t.ok(/ip routing/.test(last(h, 'SW1', 'show running-config')));
        h.type('SW2', 'enable\nconf t\nip routing\n');
        t.ok(/Invalid input|not implemented/.test(h.screen('SW2')), h.screen('SW2'));
      } },
      { name: 'the 3560 keeps its trunk to the 2960', run: function (t) {
        var h = harness.create({ preset: 'lab-full' });
        h.open('SW1'); h.open('SW2');
        h.type('SW1', 'enable\nconf t\ninterface g0/1\nswitchport trunk encapsulation dot1q\nswitchport mode trunk\nend\n');
        h.type('SW2', 'enable\nconf t\ninterface g0/1\nswitchport mode trunk\nend\n');
        h.advance(3000);
        t.ok(/Gi0\/1\s+on\s+802\.1q\s+trunking/.test(last(h, 'SW1', 'show interfaces trunk')), h.screen('SW1'));
      } }
    ]
  };
});