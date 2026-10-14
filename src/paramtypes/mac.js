// src/paramtypes/mac.js — a Cisco H.H.H MAC address parameter. [P1-05]
CT.define('paramtypes/mac', [], function () {
  'use strict';

  var MAC_RE = /^[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}$/;

  return {
    name: 'mac',
    label: function () { return 'H.H.H'; },
    match: function (tokens, i) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      if (!MAC_RE.test(tok.text)) return { ok: false, column: tok.start };
      return { ok: true, consumed: 1, value: tok.text.toLowerCase() };
    }
  };
});
