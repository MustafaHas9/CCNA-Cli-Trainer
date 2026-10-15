// tests/unit/challenge-engine.test.js — attempt flow, grading and the challenge controller (P3-04). [P3-04]
CT.define('tests/unit/challenge-engine.test', [
  'challenge/scoring', 'app/challenge-controller', 'app/challenge-env', 'sim/clock'
], function (scoring, controllerLib, challengeEnv, clockLib) {
  'use strict';

  var env = challengeEnv.collect();

  function byId(id) { return env.challenges.filter(function (c) { return c.id === id; })[0]; }

  function rig() {
    var clock = clockLib.createVirtualClock(0);
    var ended = [];
    var wall = 1000000;
    var ctrl = controllerLib.create({
      env: env, clock: clock, settings: {}, now: function () { return wall += 1000; },
      onAttemptEnd: function (a) { ended.push(a); }
    });
    return { ctrl: ctrl, clock: clock, ended: ended };
  }

  // Type `text` into a role's console; "\n" presses Enter.
  function type(r, role, text) {
    var ses = r.ctrl.current().runtime.byRole(role).session;
    text.split('').forEach(function (ch) {
      if (ch === '\n') ses.submit(); else ses.insertChar(ch);
      r.clock.runUntilIdle(0);
    });
  }

  function typeSolution(r) {
    var c = r.ctrl.current().challenge;
    Object.keys(c.solution).forEach(function (role) { type(r, role, c.solution[role].join('\n') + '\n'); });
  }

  return {
    suite: 'challenge-engine',
    env: 'any',
    cases: [
      { name: 'stars: 3 minus hints (min 1), one less after more than 3 checks, 0 for give-up', run: function (t) {
        t.equal(scoring.stars('pass', 0, 1), 3);
        t.equal(scoring.stars('pass', 1, 2), 2);
        t.equal(scoring.stars('pass', 2, 1), 1);
        t.equal(scoring.stars('pass', 3, 1), 1);
        t.equal(scoring.stars('pass', 0, 4), 2);
        t.equal(scoring.stars('pass', 2, 5), 1, 'never below one star on a pass');
        t.equal(scoring.stars('gave-up', 0, 0), 0);
        t.equal(scoring.stars('abandoned', 0, 0), 0);
      } },

      { name: 'start -> check (fail) -> hint -> check (pass) is a pass with one hint and two stars', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-cfg-r1-g00'));
        var first = r.ctrl.check();
        t.equal(first.passed, false);
        t.equal(first.results.length, 3);
        t.ok(first.results.every(function (x) { return typeof x.label === 'string' && x.label.length > 0; }), 'every check has a label');
        t.equal(r.ctrl.current().attempt.outcome, null, 'a failed check does not end the attempt');

        var h = r.ctrl.hint();
        t.deepEqual([h.number, h.of], [1, 2]);
        typeSolution(r);
        var second = r.ctrl.check();
        t.equal(second.passed, true);
        var a = r.ctrl.current().attempt;
        t.equal(a.outcome, 'pass');
        t.equal(a.hintsUsed, 1);
        t.equal(a.checkPresses, 2);
        t.equal(a.stars, 2);
        t.deepEqual(a.checks, { passed: 3, total: 3 });
        t.ok(a.commands.total > 0 && a.endedAt > a.startedAt);
        t.deepEqual(r.ctrl.current().solution, byId('d08-cfg-r1-g00').solution, 'the solution is shown after a pass');
        t.equal(r.ended.length, 1);
      } },

      { name: 'give up ends the attempt with 0 stars and shows the solution', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-cfg-r1-g00'));
        r.ctrl.giveUp();
        var a = r.ctrl.current().attempt;
        t.equal(a.outcome, 'gave-up');
        t.equal(a.stars, 0);
        t.ok(r.ctrl.current().solution);
        t.equal(r.ended.length, 1);
        r.ctrl.giveUp();
        t.equal(r.ended.length, 1, 'ending twice does nothing');
      } },

      { name: 'hints run out after the last one', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-rec-show-ip-brief'));
        t.ok(r.ctrl.hint());
        t.equal(r.ctrl.hint(), null);
        t.equal(r.ctrl.current().attempt.hintsUsed, 1);
      } },

      { name: 'a recall challenge passes on the first matching command, abbreviations included', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-rec-show-ip-brief'));
        type(r, 'R1', 'show ip interface\n');
        r.ctrl.poll();
        t.equal(r.ctrl.current().attempt.outcome, null, 'a different command does not count');
        type(r, 'R1', 'sh ip int br\n');
        r.ctrl.poll();
        var a = r.ctrl.current().attempt;
        t.equal(a.outcome, 'pass');
        t.equal(a.checkPresses, 0, 'auto-check is not a Check press');
        t.equal(a.stars, 3);
        t.equal(a.commands.errors, 1, 'the bare "show ip interface" was incomplete');
      } },

      { name: 'reset rebuilds the lab but keeps the attempt id and counts the reset', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-cfg-r1-g00'));
        var id = r.ctrl.current().attempt.attemptId;
        type(r, 'R1', 'enable\nconf t\nhostname Changed\nend\n');
        t.equal(r.ctrl.current().runtime.byRole('R1').device.running.hostname, 'Changed');
        r.ctrl.reset();
        t.equal(r.ctrl.current().attempt.attemptId, id);
        t.equal(r.ctrl.current().attempt.resets, 1);
        t.equal(r.ctrl.current().runtime.byRole('R1').device.running.hostname, 'R1', 'a fresh lab');
      } },

      { name: 'leaving or restarting an unfinished attempt records it as abandoned', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-cfg-r1-g00'));
        r.ctrl.start(byId('d08-rec-show-ip-brief'));
        t.equal(r.ended.length, 1);
        t.equal(r.ended[0].outcome, 'abandoned');
        t.equal(r.ended[0].challengeId, 'd08-cfg-r1-g00');
        r.ctrl.leave();
        t.equal(r.ended.length, 2);
        r.ctrl.leave();
        t.equal(r.ended.length, 2, 'already ended');
      } },

      { name: 'the start mode opens the console in privileged EXEC for recall challenges', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-rec-show-ip-brief'));
        t.equal(r.ctrl.current().runtime.byRole('R1').session.promptText(), 'R1#');
        r.ctrl.start(byId('d08-cfg-r1-g00'));
        t.equal(r.ctrl.current().runtime.byRole('R1').session.promptText(), 'R1>');
      } },

      { name: 'command errors are counted for the attempt record', run: function (t) {
        var r = rig();
        r.ctrl.start(byId('d08-rec-show-ip-brief'));
        type(r, 'R1', 'shw ip int br\nshow ip interface brief\n');
        r.ctrl.poll();
        t.equal(r.ctrl.current().attempt.commands.errors, 1);
      } }
    ]
  };
});
