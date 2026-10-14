// tests/unit/util-events.test.js — tiny event emitter tests. [P1-03]
CT.define('tests/unit/util-events.test', ['util/events'], function (events) {
  'use strict';
  return {
    suite: 'util-events',
    env: 'any',
    cases: [
      { name: 'on/emit calls the listener with the given args', run: function (t) {
        var e = events.createEmitter();
        var got = null;
        e.on('x', function (a, b) { got = [a, b]; });
        e.emit('x', 1, 2);
        t.deepEqual(got, [1, 2]);
      } },
      { name: 'off removes a listener', run: function (t) {
        var e = events.createEmitter();
        var calls = 0;
        var off = e.on('x', function () { calls++; });
        e.emit('x');
        off();
        e.emit('x');
        t.equal(calls, 1);
      } },
      { name: 'emit with no listeners is a no-op', run: function (t) {
        var e = events.createEmitter();
        e.emit('nothing-registered');
        t.ok(true);
      } }
    ]
  };
});
