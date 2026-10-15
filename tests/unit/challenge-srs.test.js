// tests/unit/challenge-srs.test.js — box transitions, due dates, the review queue, recompute == incremental (P3-06). [P3-06]
CT.define('tests/unit/challenge-srs.test', ['challenge/srs'], function (srs) {
  'use strict';

  var DAY = srs.DAY_MS;

  function attempt(id, outcome, endedAt, extra) {
    return Object.assign({ attemptId: id + endedAt, challengeId: id, outcome: outcome, hintsUsed: 0, stars: outcome === 'pass' ? 3 : 0, startedAt: endedAt - 1000, endedAt: endedAt }, extra || {});
  }

  return {
    suite: 'challenge-srs',
    env: 'any',
    cases: [
      { name: 'the intervals are 0, 1, 3, 7, 14 and 30 days', run: function (t) {
        t.deepEqual(srs.INTERVAL_DAYS, [0, 1, 3, 7, 14, 30]);
      } },

      { name: 'a first clean pass moves to box 1, due in one day', run: function (t) {
        var r = srs.applyAttempt(null, attempt('c', 'pass', 5000));
        t.equal(r.box, 1);
        t.equal(r.dueAt, 5000 + DAY);
        t.equal(r.passes, 1);
        t.equal(r.bestStars, 3);
      } },

      { name: 'clean passes climb one box at a time and stop at box 5', run: function (t) {
        var r = null;
        var boxes = [];
        for (var i = 1; i <= 7; i++) { r = srs.applyAttempt(r, attempt('c', 'pass', i * 1000)); boxes.push(r.box); }
        t.deepEqual(boxes, [1, 2, 3, 4, 5, 5, 5]);
        t.equal(r.dueAt, 7000 + 30 * DAY);
      } },

      { name: 'a pass with hints stays in the same box (at least 1)', run: function (t) {
        var first = srs.applyAttempt(null, attempt('c', 'pass', 1000, { hintsUsed: 1, stars: 2 }));
        t.equal(first.box, 1, 'never below box 1 on a pass');
        var up = srs.applyAttempt(srs.applyAttempt(first, attempt('c', 'pass', 2000)), attempt('c', 'pass', 3000));
        t.equal(up.box, 3);
        t.equal(srs.applyAttempt(up, attempt('c', 'pass', 4000, { hintsUsed: 2, stars: 1 })).box, 3);
      } },

      { name: 'giving up drops to box 0, due immediately', run: function (t) {
        var r = srs.applyAttempt(srs.applyAttempt(null, attempt('c', 'pass', 1000)), attempt('c', 'gave-up', 9000));
        t.equal(r.box, 0);
        t.equal(r.dueAt, 9000);
        t.equal(r.lastOutcome, 'gave-up');
      } },

      { name: 'an abandoned attempt changes nothing', run: function (t) {
        t.equal(srs.applyAttempt(null, attempt('c', 'abandoned', 1000)), null);
        var r = srs.applyAttempt(null, attempt('c', 'pass', 1000));
        t.equal(srs.applyAttempt(r, attempt('c', 'abandoned', 2000)), r);
      } },

      { name: 'status: New, Due, Passed, Mastered', run: function (t) {
        t.equal(srs.status(null, 0), 'New');
        var box1 = srs.applyAttempt(null, attempt('c', 'pass', 1000));
        t.equal(srs.status(box1, 1000 + DAY - 1), 'Passed');
        t.equal(srs.status(box1, 1000 + DAY), 'Due');
        var box3 = srs.applyAttempt(srs.applyAttempt(srs.applyAttempt(null, attempt('c', 'pass', 1000)), attempt('c', 'pass', 2000)), attempt('c', 'pass', 3000));
        t.equal(box3.box, 3);
        t.equal(srs.status(box3, 3000 + 1000), 'Mastered');
        t.equal(srs.status(box3, 3000 + 7 * DAY), 'Due', 'a mastered item comes back when its review is due');
      } },

      { name: 'the queue holds due items only, lowest box first, then earliest due, capped at 10', run: function (t) {
        var progress = {
          a: { box: 2, dueAt: 100 }, b: { box: 0, dueAt: 300 }, c: { box: 0, dueAt: 200 }, d: { box: 1, dueAt: 5000 }, e: { box: 1, dueAt: 50 }
        };
        t.deepEqual(srs.queue(progress, 1000), ['c', 'b', 'e', 'a']);
        t.deepEqual(srs.queue(progress, 1000, function (id) { return id !== 'c'; }), ['b', 'e', 'a']);
        var many = {};
        for (var i = 0; i < 15; i++) many['x' + (i < 10 ? '0' : '') + i] = { box: 0, dueAt: i };
        t.equal(srs.queue(many, 1000).length, 10);
      } },

      { name: 'progress recomputed from the history equals applying attempts one by one', run: function (t) {
        var history = [
          attempt('a', 'pass', 1000), attempt('b', 'gave-up', 1500), attempt('a', 'pass', 2000, { hintsUsed: 1, stars: 2 }),
          attempt('a', 'abandoned', 2500), attempt('b', 'pass', 3000), attempt('a', 'pass', 4000), attempt('c', 'pass', 4500, { hintsUsed: 2, stars: 1 })
        ];
        var incremental = {};
        history.forEach(function (x) {
          var next = srs.applyAttempt(incremental[x.challengeId] || null, x);
          if (next) incremental[x.challengeId] = next;
        });
        t.deepEqual(srs.recompute(history), incremental);
        t.deepEqual(srs.recompute(history.slice().reverse()), incremental, 'the order they are stored in does not matter');
      } }
    ]
  };
});
