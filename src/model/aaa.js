// src/model/aaa.js — AAA method lists: parsing the method text, looking a list up and deciding a login. [P4-21]
CT.define('model/aaa', [], function () {
  'use strict';

  var PLAIN = ['local', 'local-case', 'enable', 'line', 'none', 'if-authenticated'];
  var ACCOUNTING_RECORDS = ['start-stop', 'stop-only', 'none', 'wait-start'];

  // "group tacacs+ local" -> { methods: ['group tacacs+', 'local'] } or { error: true }.
  function parseMethods(text) {
    var words = String(text || '').trim().split(/\s+/).filter(Boolean);
    var methods = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i].toLowerCase();
      if (w === 'group') {
        if (i + 1 >= words.length) return { error: 'incomplete' };
        methods.push('group ' + words[i + 1]);
        i++;
      } else if (PLAIN.indexOf(w) !== -1) methods.push(w);
      else return { error: 'invalid' };
    }
    if (!methods.length) return { error: 'incomplete' };
    if (methods.length > 4) return { error: 'invalid' };
    return { methods: methods };
  }

  function same(l, kind, type, level, name) { return l.kind === kind && l.type === type && (l.level || null) === (level || null) && l.name === name; }

  function find(aaa, kind, type, name, level) {
    var found = aaa.lists.filter(function (l) { return same(l, kind, type, level, name); })[0];
    return found || null;
  }

  function setList(aaa, entry) {
    var at = -1;
    aaa.lists.forEach(function (l, i) { if (same(l, entry.kind, entry.type, entry.level, entry.name)) at = i; });
    if (at === -1) aaa.lists.push(entry); else aaa.lists[at] = entry;
  }

  function removeList(aaa, kind, type, name, level) {
    var before = aaa.lists.length;
    aaa.lists = aaa.lists.filter(function (l) { return !same(l, kind, type, level, name); });
    return aaa.lists.length !== before;
  }

  // The lines "aaa authentication ...", in the order IOS prints them: authentication, authorization, accounting.
  function listLines(aaa) {
    var out = [];
    ['authentication', 'authorization', 'accounting'].forEach(function (kind) {
      aaa.lists.filter(function (l) { return l.kind === kind; }).forEach(function (l) {
        var parts = ['aaa', kind, l.type];
        if (l.level !== undefined && l.level !== null) parts.push(l.level);
        parts.push(l.name);
        if (kind === 'accounting') parts.push(l.record);
        out.push(parts.concat(l.methods).join(' '));
      });
    });
    return out;
  }

  // Which methods decide a console/line login: the line's own list, else "default". null = AAA does not apply.
  function loginMethods(config, lineNode) {
    if (!config.aaa || !config.aaa.newModel) return null;
    var name = (lineNode && lineNode.loginAuth) || 'default';
    var list = find(config.aaa, 'authentication', 'login', name);
    return list ? list.methods : null;
  }

  function enableMethods(config) {
    if (!config.aaa || !config.aaa.newModel) return null;
    var list = find(config.aaa, 'authentication', 'enable', 'default');
    return list ? list.methods : null;
  }

  return { parseMethods: parseMethods, find: find, setList: setList, removeList: removeList, listLines: listLines, loginMethods: loginMethods, enableMethods: enableMethods, ACCOUNTING_RECORDS: ACCOUNTING_RECORDS };
});