// src/commands/show/nat.js — "show ip nat translations", "show ip nat statistics", "clear ip nat translation *". [P4-10]
CT.define('commands/show/nat', ['util/text', 'util/ip', 'model/config'], function (text, ip, modelConfig) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'], routerOnly: true };
  var IP_HELP = { show: 'Show running system information', ip: 'IP information', nat: 'IP NAT information' };

  function pair(address, id) { return address === null ? '---' : (id === null ? address : address + ':' + id); }

  // The columns start at fixed positions (4, 23, 42, 61) and never run into each other.
  function row(fields) {
    var starts = [0, 4, 23, 42, 61];
    var line = '';
    fields.forEach(function (f, i) {
      while (line.length < starts[i] || (i > 0 && line.charAt(line.length - 1) !== ' ')) line += ' ';
      line += f;
    });
    return line;
  }

  function translations(ctx) {
    var t = ctx.lab.natTable();
    var rows = ['Pro Inside global      Inside local       Outside local      Outside global'];
    t.statics.forEach(function (s) { rows.push(row(['---', s.global, s.local, '---', '---'])); });
    t.entries.forEach(function (e) {
      rows.push(row([e.proto || '---', pair(e.inGlobal, e.id), pair(e.inLocal, e.id), pair(e.outLocal, e.id), pair(e.outGlobal, e.id)]));
    });
    ctx.out.lines(rows);
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function statistics(ctx) {
    var t = ctx.lab.natTable();
    var nat = ctx.config.nat;
    var names = modelConfig.interfaceNames(ctx.profile, ctx.config);
    var sideOf = function (side) { return names.filter(function (n) { return ctx.config.interfaces[n].nat === side; }); };
    var extended = t.entries.filter(function (e) { return e.proto; }).length;
    var total = t.statics.length + t.entries.length;
    var secs = Math.floor(t.peakAgo / 1000);
    var lines = ['Total active translations: ' + total + ' (' + t.statics.length + ' static, ' + t.entries.length + ' dynamic; ' + extended + ' extended)'];
    lines.push('Peak translations: ' + t.peak + (t.peak ? ', occurred ' + two(Math.floor(secs / 3600)) + ':' + two(Math.floor(secs / 60) % 60) + ':' + two(secs % 60) + ' ago' : ''));
    lines.push('Outside interfaces:');
    sideOf('outside').forEach(function (n) { lines.push('  ' + n); });
    lines.push('Inside interfaces: ');
    sideOf('inside').forEach(function (n) { lines.push('  ' + n); });
    lines.push('Hits: ' + t.hits + '  Misses: ' + t.misses);
    lines.push('CEF Translated packets: ' + t.hits + ', CEF Punted packets: 0');
    lines.push('Expired translations: ' + t.expired);
    lines.push('Dynamic mappings:');
    if (nat.rules.length) lines.push('-- Inside Source');
    nat.rules.forEach(function (r, i) {
      lines.push('[Id: ' + (i + 1) + '] access-list ' + r.acl + ' ' + (r.pool ? 'pool ' + r.pool : 'interface ' + r.interface) + ' refcount ' + t.entries.filter(function (e) { return e.proto; }).length);
      var pool = r.pool && nat.pools.filter(function (p) { return p.name === r.pool; })[0];
      if (pool) {
        var size = ip.parse(pool.end) - ip.parse(pool.start) + 1;
        var used = t.entries.filter(function (e) { return !e.proto; }).length;
        lines.push(' pool ' + pool.name + ': netmask ' + pool.mask);
        lines.push('\tstart ' + pool.start + ' end ' + pool.end);
        lines.push('\ttype generic, total addresses ' + size + ', allocated ' + used + ' (' + Math.floor(used * 100 / size) + '%), misses 0');
      }
    });
    lines.push('Queued Packets: 0');
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.ip.nat.translations', modes: ['user-exec', 'priv-exec'], altScope: { nat: ROUTER }, syntax: 'show ip nat translations', pipe: true,
      help: Object.assign({ translations: 'Translation entries' }, IP_HELP), run: translations },
    { id: 'show.ip.nat.statistics', modes: ['user-exec', 'priv-exec'], altScope: { nat: ROUTER }, syntax: 'show ip nat statistics', pipe: true,
      help: Object.assign({ statistics: 'Translation statistics' }, IP_HELP), run: statistics },
    { id: 'clear.ip.nat.translation', modes: ['priv-exec'], altScope: { nat: ROUTER }, syntax: 'clear ip nat translation <word:what>',
      help: { clear: 'Reset functions', ip: 'IP', nat: 'Clear NAT', translation: 'Clear dynamic translation', '<word:what>': 'Delete all dynamic translations (*)' },
      run: function (ctx) {
        if (ctx.args.what !== '*') { ctx.out.print("% Invalid input detected at '^' marker."); return; }
        ctx.lab.clearNat();
      } }
  ];
});
