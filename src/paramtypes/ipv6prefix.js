// src/paramtypes/ipv6prefix.js — IPv6 prefix parameter type (X:X:X:X::X/<0-128>). [P4-15]
CT.define('paramtypes/ipv6prefix', ['util/ipv6'], function (ipv6) {
  'use strict';

  return {
    name: 'ipv6prefix',
    label: function () { return 'X:X:X:X::X/<0-128>'; },
    match: function (tokens, i) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      var p = ipv6.parsePrefix(tok.text);
      if (!p) return { ok: false, column: tok.start };
      return { ok: true, consumed: 1, value: ipv6.format(p.addr) + '/' + p.len };
    }
  };
});