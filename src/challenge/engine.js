// src/challenge/engine.js — one attempt at a challenge: check, hint, give up, reset, grade (ARCH §8.4). [P3-04]
CT.define('challenge/engine', ['challenge/scoring', 'util/hash'], function (scoring, hash) {
  'use strict';

  // env: { rules }. nextId() makes attempt ids; the default is deterministic per challenge, start time and count.
  function create(env) {
    var counter = 0;

    function nextId(challenge, now) {
      counter++;
      return 'a-' + hash.fnv1a32(challenge.id + ':' + now + ':' + counter).toString(16);
    }

    // One check -> { pass, detail }. all/any/not call back in here.
    function evaluate(view, check) {
      var rule = env.rules[check.rule];
      return rule.check(view, check, { evaluate: function (c) { return evaluate(view, c); } });
    }

    function labelFor(check) {
      return check.label || env.rules[check.rule].describe(check);
    }

    function start(challenge, nowMs) {
      return {
        attemptId: nextId(challenge, nowMs),
        challengeId: challenge.id,
        challengeVersion: challenge.version,
        type: challenge.type,
        day: challenge.day,
        startedAt: nowMs,
        endedAt: null,
        outcome: null,
        hintsUsed: 0,
        checkPresses: 0,
        resets: 0,
        checks: { passed: 0, total: challenge.checks.length },
        stars: 0,
        commands: { total: 0, errors: 0 },
        durationMs: 0
      };
    }

    function finish(attempt, outcome, nowMs, commands) {
      attempt.outcome = outcome;
      attempt.endedAt = nowMs;
      attempt.durationMs = nowMs - attempt.startedAt;
      attempt.stars = scoring.stars(outcome, attempt.hintsUsed, attempt.checkPresses);
      if (commands) attempt.commands = commands;
      return attempt;
    }

    function run(challenge, view) {
      var results = challenge.checks.map(function (c) {
        var r = evaluate(view, c);
        return { label: labelFor(c), pass: r.pass, detail: r.detail };
      });
      return { results: results, passed: results.every(function (r) { return r.pass; }) };
    }

    // The Check button. A full pass ends the attempt.
    function check(attempt, challenge, view, nowMs, commands) {
      attempt.checkPresses++;
      var outcome = run(challenge, view);
      attempt.checks = { passed: outcome.results.filter(function (r) { return r.pass; }).length, total: outcome.results.length };
      if (outcome.passed) finish(attempt, 'pass', nowMs, commands);
      return outcome;
    }

    // Recall challenges are checked after every command; the first pass completes them. Not a button press.
    function autoCheck(attempt, challenge, view, nowMs, commands) {
      if (attempt.outcome) return null;
      var outcome = run(challenge, view);
      if (outcome.passed) {
        attempt.checks = { passed: outcome.results.length, total: outcome.results.length };
        finish(attempt, 'pass', nowMs, commands);
      }
      return outcome;
    }

    // Reveals the next hint, or returns null when none are left.
    function hint(attempt, challenge) {
      if (attempt.hintsUsed >= challenge.hints.length) return null;
      var text = challenge.hints[attempt.hintsUsed];
      attempt.hintsUsed++;
      return { text: text, number: attempt.hintsUsed, of: challenge.hints.length };
    }

    function giveUp(attempt, nowMs, commands) { return finish(attempt, 'gave-up', nowMs, commands); }
    function abandon(attempt, nowMs, commands) { return finish(attempt, 'abandoned', nowMs, commands); }

    // Same attempt, fresh lab: the controller rebuilds the lab; this only counts it.
    function reset(attempt) { attempt.resets++; return attempt; }

    return { start: start, check: check, autoCheck: autoCheck, hint: hint, giveUp: giveUp, abandon: abandon, reset: reset, run: run };
  }

  return { create: create };
});
