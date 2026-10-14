// tests/unit/sim-single-device.test.js — sim/derive + sim/events, Phase 1 (single device, no
// links) rules only (ARCHITECTURE §9.1, §9.3). [P1-12]
CT.define('tests/unit/sim-single-device.test', ['sim/derive', 'sim/events'], function (derive, events) {
  'use strict';

  return {
    suite: 'sim-single-device',
    env: 'any',
    cases: [
      { name: 'a shut interface derives administratively down / down', run: function (t) {
        t.deepEqual(derive.deriveInterface({ shutdown: true }), { status: 'administratively down', protocol: 'down' });
      } },

      { name: 'an unshut interface derives down / down (no link in Phase 1)', run: function (t) {
        t.deepEqual(derive.deriveInterface({ shutdown: false }), { status: 'down', protocol: 'down' });
      } },

      { name: 'deriveDevice covers every configured interface', run: function (t) {
        var device = { running: { interfaces: { 'GigabitEthernet0/0': { shutdown: true }, 'GigabitEthernet0/1': { shutdown: false } } } };
        t.deepEqual(derive.deriveDevice(device), {
          'GigabitEthernet0/0': { status: 'administratively down', protocol: 'down' },
          'GigabitEthernet0/1': { status: 'down', protocol: 'down' }
        });
      } },

      { name: '"no shutdown" with no link: administratively down -> down is LINK-3-UPDOWN', run: function (t) {
        var prev = { status: 'administratively down', protocol: 'down' };
        var next = { status: 'down', protocol: 'down' };
        t.deepEqual(events.diffInterface(prev, next, 'GigabitEthernet0/0'), [
          { text: '%LINK-3-UPDOWN: Interface GigabitEthernet0/0, changed state to down', delayMs: 0 }
        ]);
      } },

      { name: '"shutdown": down -> administratively down is LINK-5-CHANGED, no LINEPROTO (protocol unchanged)', run: function (t) {
        var prev = { status: 'down', protocol: 'down' };
        var next = { status: 'administratively down', protocol: 'down' };
        t.deepEqual(events.diffInterface(prev, next, 'GigabitEthernet0/0'), [
          { text: '%LINK-5-CHANGED: Interface GigabitEthernet0/0, changed state to administratively down', delayMs: 0 }
        ]);
      } },

      { name: 'no change produces no events', run: function (t) {
        var state = { status: 'down', protocol: 'down' };
        t.deepEqual(events.diffInterface(state, state, 'GigabitEthernet0/0'), []);
      } },

      { name: 'diffDevice walks interfaces in the given order and only reports real transitions', run: function (t) {
        var prev = {
          'GigabitEthernet0/0': { status: 'administratively down', protocol: 'down' },
          'GigabitEthernet0/1': { status: 'down', protocol: 'down' }
        };
        var next = {
          'GigabitEthernet0/0': { status: 'down', protocol: 'down' },
          'GigabitEthernet0/1': { status: 'down', protocol: 'down' }
        };
        t.deepEqual(events.diffDevice(prev, next, ['GigabitEthernet0/0', 'GigabitEthernet0/1']), [
          { text: '%LINK-3-UPDOWN: Interface GigabitEthernet0/0, changed state to down', delayMs: 0 }
        ]);
      } }
    ]
  };
});
