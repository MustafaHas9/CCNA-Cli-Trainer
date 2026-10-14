// src/paramtypes/ipv4.js — dotted-quad IPv4 address parameter type. [P1-05]
CT.define('paramtypes/ipv4', ['util/ip'], function (ip) {
  'use strict';

  return {
    name: 'ipv4',
    label: function () { return 'A.B.C.D'; },
    match: function (tokens, i) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      if (ip.parse(tok.text) === null) return { ok: false, column: tok.start };
      return { ok: true, consumed: 1, value: tok.text };
    }
  };
});
