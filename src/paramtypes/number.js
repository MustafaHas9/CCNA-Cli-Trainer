// src/paramtypes/number.js — an integer parameter, optionally range-checked via its arg "lo-hi". [P1-05]
CT.define('paramtypes/number', [], function () {
  'use strict';

  var RANGE_RE = /^(\d+)-(\d+)$/;

  return {
    name: 'number',
    label: function (arg) { return '<' + arg + '>'; },
    match: function (tokens, i, arg) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      if (!/^\d+$/.test(tok.text)) return { ok: false, column: tok.start };
      var n = parseInt(tok.text, 10);
      var range = arg ? RANGE_RE.exec(arg) : null;
      if (range) {
        var lo = parseInt(range[1], 10);
        var hi = parseInt(range[2], 10);
        if (n < lo || n > hi) return { ok: false, column: tok.start };
      }
      return { ok: true, consumed: 1, value: n };
    }
  };
});
