// src/app/challenge-controller.js — runs one challenge at a time: its lab, consoles, attempt, check/hint/give up/reset. [P3-04]
CT.define('app/challenge-controller', [
  'app/lab-runtime', 'challenge/instantiate', 'challenge/engine', 'challenge/view'
], function (labRuntime, instantiateLib, engineLib, viewLib) {
  'use strict';

  // opts: { env (app/challenge-env), clock, now() wall-clock ms, settings, onAttemptEnd(attemptRecord) }
  function create(opts) {
    var engine = engineLib.create({ rules: opts.env.rules });
    var current = null;

    function build(challenge) {
      var inst = instantiateLib.instantiate(challenge, opts.env);
      var start = challenge.lab.start;
      var startMode = {};
      if (start) startMode[inst.deviceId(start.device)] = start.mode;
      var runtime = labRuntime.create({ lab: inst.lab, registry: opts.env.registry, clock: opts.clock, settings: opts.settings, startMode: startMode });
      var view = viewLib.create({
        lab: inst.lab, registry: opts.env.registry, deviceId: inst.deviceId,
        facade: function (role) { return runtime.byRole(role).parts.lab; },
        modeOf: function (role) { return runtime.byRole(role).session.currentModeId(); },
        selected: function () { return current ? current.selected : null; }
      });
      return { inst: inst, runtime: runtime, view: view };
    }

    function commandTotals() {
      var total = 0;
      var errors = 0;
      current.runtime.entries.forEach(function (e) {
        total += e.device.runtime.commandLog.length;
        errors += e.device.runtime.commandErrors || 0;
      });
      return { total: total, errors: errors };
    }

    function ended() {
      if (opts.onAttemptEnd) opts.onAttemptEnd(current.attempt);
    }

    // Leaving an unfinished attempt records it as abandoned (it does not affect SRS).
    function leave() {
      if (!current || current.attempt.outcome) return;
      engine.abandon(current.attempt, opts.now(), commandTotals());
      ended();
    }

    function start(challenge) {
      leave();
      var parts = build(challenge);
      current = {
        challenge: challenge, attempt: engine.start(challenge, opts.now()), runtime: parts.runtime, view: parts.view, lab: parts.inst.lab,
        lastCheck: null, hints: [], solution: null, selected: null
      };
      return current;
    }

    function revealSolutionIfDone() {
      if (current.attempt.outcome === 'pass' || current.attempt.outcome === 'gave-up') current.solution = current.challenge.type === 'quiz' ? null : current.challenge.solution;
    }

    function check() {
      if (!current || current.attempt.outcome) return current && current.lastCheck;
      current.lastCheck = engine.check(current.attempt, current.challenge, current.view, opts.now(), commandTotals());
      if (current.attempt.outcome) { revealSolutionIfDone(); ended(); }
      return current.lastCheck;
    }

    function hint() {
      if (!current || current.attempt.outcome) return null;
      var h = engine.hint(current.attempt, current.challenge);
      if (h) current.hints.push(h);
      return h;
    }

    function giveUp() {
      if (!current || current.attempt.outcome) return;
      engine.giveUp(current.attempt, opts.now(), commandTotals());
      revealSolutionIfDone();
      ended();
    }

    // A quiz answer: pick it and mark it straight away.
    function answer(index) {
      if (!current || current.attempt.outcome || current.challenge.type !== 'quiz') return null;
      current.selected = index;
      return check();
    }

    // Same attempt, fresh lab.
    function reset() {
      if (!current || current.attempt.outcome) return;
      engine.reset(current.attempt);
      var parts = build(current.challenge);
      current.runtime = parts.runtime;
      current.view = parts.view;
      current.lab = parts.inst.lab;
      current.lastCheck = null;
    }

    // Called after every keystroke batch: recall challenges complete themselves on the first matching command.
    function poll() {
      if (!current || current.attempt.outcome || current.challenge.type !== 'recall') return;
      var outcome = engine.autoCheck(current.attempt, current.challenge, current.view, opts.now(), commandTotals());
      if (current.attempt.outcome) {
        current.lastCheck = outcome;
        revealSolutionIfDone();
        ended();
      }
    }

    return { start: start, answer: answer, check: check, hint: hint, giveUp: giveUp, reset: reset, poll: poll, leave: leave, current: function () { return current; } };
  }

  return { create: create };
});
