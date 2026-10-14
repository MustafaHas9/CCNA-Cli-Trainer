// src/paramtypes/interface.js — an interface name, resolved against the device's profile. [P1-05]
CT.define('paramtypes/interface', ['model/ifname'], function (ifname) {
  'use strict';

  return {
    name: 'interface',
    label: function () { return 'WORD'; },
    match: function (tokens, i, arg, mctx) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      var profile = mctx && mctx.profile;
      if (!profile) return { ok: false, column: tok.start };

      var r1 = ifname.parse(tok.text, profile);
      if (r1.ok) return { ok: true, consumed: 1, value: r1.name };

      if (tokens[i + 1]) {
        var combined = tok.text + ' ' + tokens[i + 1].text;
        var r2 = ifname.parse(combined, profile);
        if (r2.ok) return { ok: true, consumed: 2, value: r2.name };
      }

      return { ok: false, column: tok.start + (r1.column || 0) };
    },
    help: function (tokens, i, arg, mctx) {
      var profile = mctx && mctx.profile;
      if (!profile) return [];
      return profile.interfaceTypes.map(function (t) {
        return { label: t.type, desc: t.help };
      });
    }
  };
});
