// src/paramtypes/ipv6.js — IPv6 address parameter type (X:X:X:X::X). [P4-15]
CT.define('paramtypes/ipv6', ['util/ipv6'], function (ipv6) {
  'use strict';

  return {
    name: 'ipv6',
    label: function () { return 'X:X:X:X::X'; },
    match: function (tokens, i) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      if (ipv6.parse(tok.text) === null) return { ok: false, column: tok.start };
      return { ok: true, consumed: 1, value: ipv6.format(ipv6.parse(tok.text)) };
    }
  };
});