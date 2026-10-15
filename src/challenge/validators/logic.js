// src/challenge/validators/logic.js — all / any / not: combine other checks (ARCH §8.3). [P3-02]
CT.define('challenge/validators/logic', [], function () {
  'use strict';

  // ctx.evaluate(check) -> { pass, detail } supplied by the engine, so composed checks use the same rules.
  function evaluate(ctx, list) { return list.map(function (c) { return ctx.evaluate(c); }); }

  return [
    {
      rule: 'all',
      params: {},
      describe: function () { return 'all of these hold'; },
      check: function (view, p, ctx) {
        var results = evaluate(ctx, p.checks);
        return { pass: results.every(function (r) { return r.pass; }), detail: results.filter(function (r) { return !r.pass; }).map(function (r) { return r.detail; }).join('; ') };
      }
    },
    {
      rule: 'any',
      params: {},
      describe: function () { return 'at least one of these holds'; },
      check: function (view, p, ctx) {
        var results = evaluate(ctx, p.checks);
        return { pass: results.some(function (r) { return r.pass; }), detail: results.map(function (r) { return r.detail; }).join('; ') };
      }
    },
    {
      rule: 'not',
      params: {},
      describe: function () { return 'this does not hold'; },
      check: function (view, p, ctx) {
        var r = ctx.evaluate(p.check);
        return { pass: !r.pass, detail: r.detail };
      }
    }
  ];
});
