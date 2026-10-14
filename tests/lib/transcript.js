// tests/lib/transcript.js — a thin wrapper that runs a keystroke script and asserts the screen. [P1-08]
CT.define('tests/lib/transcript', ['tests/lib/harness'], function (harness) {
  'use strict';

  function assertStep(t, h, step) {
    if (step.open) h.open(step.device);
    if (step.keys != null) h.type(step.device, step.keys);
    if (step.advance != null) h.advance(step.advance);
    if (step.expect != null) t.screen(h.screen(step.device), step.expect, { match: step.match || 'full' });
  }

  function run(t, def) {
    var h = harness.create({ preset: def.preset, setup: def.setup, settings: def.settings });

    if (def.steps) {
      def.steps.forEach(function (step) { assertStep(t, h, step); });
      return h;
    }

    h.open(def.device);
    if (def.keys != null) h.type(def.device, def.keys);
    if (def.expect != null) t.screen(h.screen(def.device), def.expect, { match: def.match || 'full' });
    return h;
  }

  return { run: run };
});
