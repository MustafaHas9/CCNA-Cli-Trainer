// src/paramtypes/line.js — consumes the rest of the raw line, preserving internal spacing. [P1-05]
CT.define('paramtypes/line', [], function () {
  'use strict';

  return {
    name: 'line',
    label: function () { return 'LINE'; },
    match: function (tokens, i, arg, mctx) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      var raw = mctx && mctx.rawLine != null ? mctx.rawLine : tok.text;
      var text = raw.slice(tok.start).replace(/[ \t]+$/, '');
      return { ok: true, consumed: tokens.length - i, value: text };
    }
  };
});
