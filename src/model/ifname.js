// src/model/ifname.js — parses/formats interface names against a device profile's interface types. [P1-04]
CT.define('model/ifname', ['util/text'], function () {
  'use strict';

  // Accepts any case-insensitive prefix of a profile's interface type name, optionally
  // followed by a single space, then a slot/port pair ("0/0") or, for virtual types, a
  // bare number. Returns { ok:true, name } or { ok:false, column } where column is the
  // 0-based offset into the ORIGINAL input string of the invalid component.
  function parse(inputRaw, profile) {
    var input = String(inputRaw).trim();
    var m = /^([A-Za-z][A-Za-z-]*)( ?)(.*)$/.exec(input);
    if (!m || !m[1]) return { ok: false, column: 0 };

    var letters = m[1];
    var rest = m[3];
    var restStart = letters.length + m[2].length;
    var lettersLower = letters.toLowerCase();

    var candidates = profile.interfaceTypes.filter(function (t) {
      return t.type.toLowerCase().indexOf(lettersLower) === 0;
    });
    if (candidates.length !== 1) return { ok: false, column: 0 };
    var typeDef = candidates[0];

    if (typeDef.virtual) {
      var vm = /^(\d+)$/.exec(rest);
      if (!vm) return { ok: false, column: restStart };
      var num = parseInt(vm[1], 10);
      if (num < typeDef.range[0] || num > typeDef.range[1]) return { ok: false, column: restStart };
      return { ok: true, name: typeDef.type + num };
    }

    // A router's physical port may carry subinterfaces: "0/0.10".
    var sm = /^(\d+\/\d+)\.(\d+)$/.exec(rest);
    var sub = null;
    if (sm && profile.kind === 'router') {
      if (Number(sm[2]) < 1) return { ok: false, column: restStart + sm[1].length + 1 };
      rest = sm[1];
      sub = Number(sm[2]);
    }

    var pm = /^(\d+)\/(\d+)$/.exec(rest);
    if (!pm) return { ok: false, column: restStart };
    var slotNum = parseInt(pm[1], 10);
    var portNum = parseInt(pm[2], 10);
    var slotStart = restStart;
    var portStart = restStart + pm[1].length + 1;

    var slotDef = null;
    (typeDef.slots || []).forEach(function (s) { if (s.slot === slotNum) slotDef = s; });
    if (!slotDef) return { ok: false, column: slotStart };
    if (portNum < slotDef.ports[0] || portNum > slotDef.ports[1]) return { ok: false, column: portStart };

    return { ok: true, name: typeDef.type + slotNum + '/' + portNum + (sub === null ? '' : '.' + sub) };
  }

  function typeDefForName(name, profile) {
    var found = null;
    profile.interfaceTypes.forEach(function (t) {
      if (name.indexOf(t.type) === 0 && (!found || t.type.length > found.type.length)) found = t;
    });
    return found;
  }

  function short(name, profile) {
    var t = typeDefForName(name, profile);
    if (!t) return name;
    return t.short + name.slice(t.type.length);
  }

  function cdpShort(name, profile) {
    var t = typeDefForName(name, profile);
    if (!t) return name;
    return (t.cdpShort || t.short) + ' ' + name.slice(t.type.length);
  }

  return { parse: parse, typeDefForName: typeDefForName, short: short, cdpShort: cdpShort };
});
