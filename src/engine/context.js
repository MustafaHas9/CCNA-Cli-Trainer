// src/engine/context.js — builds the ctx object passed to every command handler. [P1-08]
CT.define('engine/context', [], function () {
  'use strict';

  // opts: { args, negated, raw, modeId, device, session, clock, out, lab,
  //         enterMode, exitMode, endConfig, configChanged, log }
  function build(opts) {
    return {
      args: opts.args || {},
      negated: !!opts.negated,
      raw: opts.raw,
      mode: opts.modeId,
      modeContext: opts.modeContext || null,
      device: opts.device || null,
      profile: opts.device ? opts.device.profile : null,
      config: opts.device ? opts.device.running : null,
      session: opts.session,
      clock: opts.clock,
      out: opts.out,
      lab: opts.lab || null,
      enterMode: opts.enterMode,
      exitMode: opts.exitMode,
      endConfig: opts.endConfig,
      configChanged: opts.configChanged || function () {},
      log: opts.log || function () {},
      sleep: function (ms) { return { kind: 'sleep', ms: ms }; },
      ask: function (askOpts) { return { kind: 'ask', opts: askOpts }; }
    };
  }

  return { build: build };
});
