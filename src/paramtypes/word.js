// src/paramtypes/word.js — a single opaque token parameter (IOS "WORD"). [P1-05]
CT.define('paramtypes/word', [], function () {
  'use strict';

  return {
    name: 'word',
    label: function () { return 'WORD'; },
    match: function (tokens, i) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      return { ok: true, consumed: 1, value: tok.text };
    }
  };
});
