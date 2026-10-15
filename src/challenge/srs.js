// src/challenge/srs.js — Leitner-style review boxes, due dates and the review queue (ARCH §8.6). [P3-06]
CT.define('challenge/srs', [], function () {
  'use strict';

  var DAY_MS = 86400000;
  var INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
  var TOP_BOX = INTERVAL_DAYS.length - 1;
  var MASTERED_BOX = 3;
  var QUEUE_LIMIT = 10;

  function dueAtFor(box, endedAt) { return endedAt + INTERVAL_DAYS[box] * DAY_MS; }

  // The record after one finished attempt. Abandoned attempts change nothing (they stay in the history only).
  // Pass with no hints -> next box; pass with hints -> same box (at least 1); gave up -> box 0.
  function applyAttempt(record, attempt) {
    if (attempt.outcome !== 'pass' && attempt.outcome !== 'gave-up') return record;
    var prev = record || { box: 0, dueAt: 0, attempts: 0, passes: 0, bestStars: 0 };
    var box;
    if (attempt.outcome === 'gave-up') box = 0;
    else if (attempt.hintsUsed === 0) box = Math.min(TOP_BOX, prev.box + 1);
    else box = Math.max(1, prev.box);
    return {
      box: box,
      dueAt: dueAtFor(box, attempt.endedAt),
      attempts: prev.attempts + 1,
      passes: prev.passes + (attempt.outcome === 'pass' ? 1 : 0),
      bestStars: Math.max(prev.bestStars, attempt.stars),
      lastOutcome: attempt.outcome,
      updatedAt: attempt.endedAt
    };
  }

  // Replays a whole history in time order: the same result as applying each attempt as it happened.
  function recompute(attempts) {
    var sorted = attempts.slice().sort(function (a, b) { return (a.endedAt || 0) - (b.endedAt || 0); });
    var out = {};
    sorted.forEach(function (a) {
      var next = applyAttempt(out[a.challengeId] || null, a);
      if (next) out[a.challengeId] = next;
    });
    return out;
  }

  // 'New' (never finished), 'Due', 'Mastered' (box 3+), else 'Passed'.
  function status(record, nowMs) {
    if (!record) return 'New';
    if (record.dueAt <= nowMs) return 'Due';
    return record.box >= MASTERED_BOX ? 'Mastered' : 'Passed';
  }

  // Challenge ids to review now: due ones, lowest box first, then earliest due; capped per session.
  function queue(progress, nowMs, visible) {
    return Object.keys(progress).filter(function (id) {
      return progress[id].dueAt <= nowMs && (!visible || visible(id));
    }).sort(function (a, b) {
      return progress[a].box - progress[b].box || progress[a].dueAt - progress[b].dueAt || (a < b ? -1 : 1);
    }).slice(0, QUEUE_LIMIT);
  }

  return {
    applyAttempt: applyAttempt, recompute: recompute, status: status, queue: queue,
    INTERVAL_DAYS: INTERVAL_DAYS, DAY_MS: DAY_MS, MASTERED_BOX: MASTERED_BOX, QUEUE_LIMIT: QUEUE_LIMIT
  };
});
