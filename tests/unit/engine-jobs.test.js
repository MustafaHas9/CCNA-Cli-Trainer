// tests/unit/engine-jobs.test.js — jobs.run for plain and generator handlers; sleep/ask/interrupt. [P1-08]
CT.define('tests/unit/engine-jobs.test', ['engine/jobs', 'sim/clock'], function (jobs, clockLib) {
  'use strict';

  return {
    suite: 'engine-jobs',
    env: 'any',
    cases: [
      { name: 'a plain handler runs synchronously and calls onDone once', run: function (t) {
        var calls = 0;
        var ctx = {};
        jobs.run(function (c) { return 42; }, ctx, function (err, result) {
          calls++;
          t.equal(err, null);
          t.equal(result, 42);
        });
        t.equal(calls, 1);
      } },

      { name: 'a plain handler that throws reports the error to onDone', run: function (t) {
        var caught = null;
        jobs.run(function () { throw new Error('boom'); }, {}, function (err) { caught = err; });
        t.ok(caught && caught.message === 'boom');
      } },

      { name: 'a generator job pauses on ctx.sleep and only finishes once the clock advances that far', run: function (t) {
        var clock = clockLib.createVirtualClock(0);
        var ctx = { clock: clock, sleep: function (ms) { return { kind: 'sleep', ms: ms }; } };
        var done = false, result = null;
        jobs.run(function* (c) {
          yield c.sleep(2000);
          return 'woke up';
        }, ctx, function (err, r) { done = true; result = r; });

        t.equal(done, false, 'must not finish before the sleep elapses');
        clock.advance(1000);
        t.equal(done, false, 'must not finish halfway through the sleep');
        clock.advance(1000);
        t.equal(done, true);
        t.equal(result, 'woke up');
      } },

      { name: 'ctx.ask suspends the job until the session resolves it', run: function (t) {
        var clock = clockLib.createVirtualClock(0);
        var pendingCallback = null;
        var ctx = {
          clock: clock,
          ask: function (opts) { return { kind: 'ask', opts: opts }; },
          session: { _awaitInput: function (opts, cb) { pendingCallback = cb; } }
        };
        var result = null;
        jobs.run(function* (c) {
          var answer = yield c.ask({ prompt: 'Password: ' });
          return 'got:' + answer;
        }, ctx, function (err, r) { result = r; });

        t.equal(result, null, 'must wait for the answer');
        t.ok(typeof pendingCallback === 'function');
        pendingCallback('secret');
        t.equal(result, 'got:secret');
      } },

      { name: 'interrupting a sleeping job delivers an Interrupt into the generator', run: function (t) {
        var clock = clockLib.createVirtualClock(0);
        var ctx = { clock: clock, sleep: function (ms) { return { kind: 'sleep', ms: ms }; } };
        var caughtName = null;
        var job = jobs.run(function* (c) {
          try {
            yield c.sleep(5000);
          } catch (e) {
            caughtName = e.name;
          }
          return 'recovered';
        }, ctx, function (err, r) {});

        t.equal(job.active(), true);
        job.interrupt();
        t.equal(caughtName, 'Interrupt');
        t.equal(job.active(), false);
      } }
    ]
  };
});
