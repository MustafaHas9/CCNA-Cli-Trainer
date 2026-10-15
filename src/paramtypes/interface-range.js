// src/paramtypes/interface-range.js — "f0/5 - 12 , f0/20" style interface lists, expanded to port names. [P2-05]
CT.define('paramtypes/interface-range', ['model/ifname'], function (ifname) {
  'use strict';

  // letters, slot/port, then optionally "- [letters slot/]port".
  var GROUP_RE = /^(\s*)([A-Za-z]+)\s*(\d+)\/(\d+)(?:\s*-\s*(?:([A-Za-z]+)\s*(\d+)\/)?(\d+))?\s*$/;

  function portRange(typeDef, slot) {
    var found = null;
    (typeDef.slots || []).forEach(function (s) { if (s.slot === slot) found = s.ports; });
    return found;
  }

  // Returns { names } or { column } (an offset into text) for one comma-free group starting at `base`.
  function parseGroup(text, base, profile) {
    var m = GROUP_RE.exec(text);
    if (!m) return { column: base + (text.length - text.replace(/^\s+/, '').length) };
    var lead = m[1].length;
    var lettersAt = base + lead;
    var slotAt = lettersAt + text.slice(lead).indexOf(m[3], m[2].length);
    var portAt = slotAt + m[3].length + 1;

    var start = ifname.parse(m[2] + m[3] + '/' + m[4], profile);
    if (!start.ok) {
      if (start.column === 0) return { column: lettersAt };
      return { column: start.column === m[2].length ? slotAt : portAt };
    }
    var typeDef = ifname.typeDefForName(start.name, profile);
    var slot = parseInt(m[3], 10);
    var first = parseInt(m[4], 10);
    var last = first;

    if (m[7] !== undefined) {
      var endAt = base + text.lastIndexOf(m[7]);
      last = parseInt(m[7], 10);
      if (m[5] !== undefined) {
        var other = ifname.parse(m[5] + m[6] + '/' + m[7], profile);
        if (!other.ok || ifname.typeDefForName(other.name, profile) !== typeDef || parseInt(m[6], 10) !== slot) {
          return { column: base + text.indexOf(m[5], text.indexOf('-')) };
        }
      }
      var ports = portRange(typeDef, slot);
      if (last < first || last > ports[1]) return { column: endAt };
    }

    var names = [];
    for (var p = first; p <= last; p++) names.push(typeDef.type + slot + '/' + p);
    return { names: names };
  }

  return {
    name: 'ifrange',
    label: function () { return 'WORD'; },
    // Consumes the rest of the line (several tokens: "f0/5", "-", "12", ",", ...).
    match: function (tokens, i, arg, mctx) {
      var tok = tokens[i];
      if (!tok) return { ok: false, column: null };
      var profile = mctx && mctx.profile;
      if (!profile) return { ok: false, column: tok.start };
      var raw = mctx.rawLine != null ? mctx.rawLine : tok.text;
      var text = raw.slice(tok.start).replace(/\s+$/, '');

      var names = [];
      var offset = 0;
      var parts = text.split(',');
      for (var k = 0; k < parts.length; k++) {
        var g = parseGroup(parts[k], tok.start + offset, profile);
        if (g.column !== undefined) return { ok: false, column: g.column };
        g.names.forEach(function (n) { if (names.indexOf(n) === -1) names.push(n); });
        offset += parts[k].length + 1;
      }
      return { ok: true, consumed: tokens.length - i, value: names };
    },
    help: function (tokens, i, arg, mctx) {
      var profile = mctx && mctx.profile;
      if (!profile) return [];
      return profile.interfaceTypes.filter(function (t) { return !t.virtual; }).map(function (t) {
        return { label: t.type, desc: t.help };
      });
    }
  };
});
