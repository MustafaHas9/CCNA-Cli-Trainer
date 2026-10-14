// src/engine/jobs.js — runs a command handler, plain or generator, with sleep/ask/interrupt support. [P1-08]
CT.define('engine/jobs', [], function () {
  'use strict';

  function isGeneratorFunction(fn) {
    return !!fn && fn.constructor && fn.constructor.name === 'GeneratorFunction';
  }

  function InterruptError() {
    var e = new Error('Interrupted');
    e.name = 'Interrupt';
    return e;
  }

  // run(handler, ctx, onDone): onDone(err, result). Returns a job handle with .interrupt().
  function run(handler, ctx, onDone) {
    if (!isGeneratorFunction(handler)) {
      var err = null, result;
      try { result = handler(ctx); } catch (e) { err = e; }
      onDone(err, result);
      return { interrupt: function () {}, active: function () { return false; } };
    }

    var gen = handler(ctx);
    var active = true;

    function step(input, isThrow) {
      if (!active) return;
      var res;
      try {
        res = isThrow ? gen.throw(input) : gen.next(input);
      } catch (e) {
        active = false;
        onDone(e, null);
        return;
      }
      if (res.done) {
        active = false;
        onDone(null, res.value);
        return;
      }
      var y = res.value;
      if (y && y.kind === 'sleep') {
        ctx.clock.schedule(y.ms, function () { step(undefined, false); });
      } else if (y && y.kind === 'ask') {
        ctx.session._awaitInput(y.opts, function (answer) { step(answer, false); });
      } else {
        step(undefined, false);
      }
    }

    step(undefined, false);

    return {
      interrupt: function () { if (active) step(InterruptError(), true); },
      active: function () { return active; }
    };
  }

  return { run: run, InterruptError: InterruptError, isGeneratorFunction: isGeneratorFunction };
});
