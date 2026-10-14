// tests/unit/util-time.test.js — uptime and Packet Tracer boot-clock formatting tests. [P1-03]
CT.define('tests/unit/util-time.test', ['util/time'], function (time) {
  'use strict';
  return {
    suite: 'util-time',
    env: 'any',
    cases: [
      { name: 'uptime(0) is "0 minutes"', run: function (t) { t.equal(time.uptime(0), '0 minutes'); } },
      { name: 'uptime(60000) is singular "1 minute"', run: function (t) { t.equal(time.uptime(60000), '1 minute'); } },
      { name: 'uptime(3723000) is "1 hour, 2 minutes"', run: function (t) { t.equal(time.uptime(3723000), '1 hour, 2 minutes'); } },
      { name: 'uptime includes days once past 24 hours', run: function (t) {
        t.equal(time.uptime((3 * 24 * 60 + 60) * 60000), '3 days, 1 hour, 0 minutes');
      } },
      { name: 'ptClock formats the fixed boot epoch correctly', run: function (t) {
        t.equal(time.ptClock(754567), '*00:12:34.567 UTC Mon Mar 1 1993');
      } },
      { name: 'ptClock at ms=0 is exactly midnight on the boot date', run: function (t) {
        t.equal(time.ptClock(0), '*00:00:00.000 UTC Mon Mar 1 1993');
      } }
    ]
  };
});
