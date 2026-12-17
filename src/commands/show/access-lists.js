// src/commands/show/access-lists.js — "show [ip] access-lists", "clear [ip] access-list counters". [P4-09]
CT.define('commands/show/access-lists', ['model/acl'], function (acl) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };

  function show(ctx) {
    var hits = ctx.lab.aclHits();
    var lines = [];
    (ctx.config.acls || []).forEach(function (list) {
      if (ctx.args.name && ctx.args.name !== list.name) return;
      lines.push((list.type === 'standard' ? 'Standard' : 'Extended') + ' IP access list ' + list.name);
      list.entries.forEach(function (e) {
        var line = acl.showLine(e, (hits[list.name] || {})[e.seq]);
        if (line) lines.push(line);
      });
    });
    ctx.out.lines(lines);
  }

  function clear(ctx) { ctx.lab.clearAclHits(ctx.args.name || null); }

  var SHOW_HELP = { show: 'Show running system information', 'access-lists': 'List access lists', '<word:name>': 'Name of access list', ip: 'IP information' };
  var CLEAR_HELP = { clear: 'Reset functions', 'access-list': 'Clear access list statistical information', counters: 'Clear access list counters', '<word:name>': 'Access list name', ip: 'IP', };

  return [
    { id: 'show.access-lists', modes: ['user-exec', 'priv-exec'], altScope: { 'access-lists': ROUTER }, syntax: 'show access-lists [<word:name>]', pipe: true, help: SHOW_HELP, run: show },
    { id: 'show.ip.access-lists', modes: ['user-exec', 'priv-exec'], altScope: { 'access-lists': ROUTER }, syntax: 'show ip access-lists [<word:name>]', pipe: true, help: SHOW_HELP, run: show },
    { id: 'clear.access-list.counters', modes: ['priv-exec'], altScope: { 'access-list': ROUTER }, syntax: 'clear access-list counters [<word:name>]', help: CLEAR_HELP, run: clear },
    { id: 'clear.ip.access-list.counters', modes: ['priv-exec'], altScope: { 'access-list': ROUTER }, syntax: 'clear ip access-list counters [<word:name>]', help: CLEAR_HELP, run: clear }
  ];
});
