// src/commands/global/logging.js — "logging host|buffered|console|monitor|trap": where syslog messages go. [P4-12]
CT.define('commands/global/logging', [], function () {
  'use strict';

  var LEVELS = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];
  var HELP = {
    logging: 'Modify message logging facilities', host: 'Set syslog server IP address and parameters', '<ipv4:addr>': 'IP address of the logging host',
    buffered: 'Set buffered logging parameters', '<number(4096-2147483647):size>': 'Logging buffer size', console: 'Set console logging level',
    monitor: 'Set terminal line (monitor) logging level', trap: 'Set syslog server logging level', '<word:level>': 'Logging severity level (0-7 or a name)'
  };

  // "warnings" or "4" -> 'warnings'; null when it is neither.
  function levelName(word) {
    var w = String(word).toLowerCase();
    if (/^[0-7]$/.test(w)) return LEVELS[Number(w)];
    var found = LEVELS.filter(function (l) { return l.indexOf(w) === 0 || (w === 'warning' && l === 'warnings') || (w === 'error' && l === 'errors'); });
    return found.length === 1 ? found[0] : (LEVELS.indexOf(w) !== -1 ? w : null);
  }

  function levelSpec(key, keyword) {
    var syntax = 'logging ' + keyword + (keyword === 'trap' ? ' <word:level>' : ' [<word:level>]');
    return {
      id: 'global.logging.' + keyword, modes: ['global-config'], syntax: syntax, help: HELP, no: { syntax: 'logging ' + keyword + ' [<word:level>]' },
      run: function (ctx) {
        if (ctx.negated) { ctx.config.logging[key] = key === 'console' || key === 'monitor' ? 'none' : null; ctx.configChanged('config'); return; }
        var level = ctx.args.level === undefined ? 'debugging' : levelName(ctx.args.level);
        if (!level) { ctx.out.print('% Invalid input detected at \'^\' marker.'); return; }
        ctx.config.logging[key] = level;
        ctx.configChanged('config');
      }
    };
  }

  function lines(tree) {
    var l = tree.logging, out = [];
    if (l.buffered !== null) out.push('logging buffered' + (l.buffered === 4096 ? '' : ' ' + l.buffered));
    if (l.console === 'none') out.push('no logging console'); else if (l.console && l.console !== 'debugging') out.push('logging console ' + l.console);
    if (l.monitor === 'none') out.push('no logging monitor'); else if (l.monitor && l.monitor !== 'debugging') out.push('logging monitor ' + l.monitor);
    if (l.trap && l.trap !== 'informational') out.push('logging trap ' + l.trap);
    l.hosts.forEach(function (h) { out.push('logging host ' + h); });
    return out;
  }

  return [
    {
      id: 'global.logging.host', modes: ['global-config'], syntax: 'logging host <ipv4:addr>', help: HELP, no: { syntax: 'logging host <ipv4:addr>' },
      render: { section: 'mgmt', order: 10, lines: lines },
      examples: ['logging host 10.1.1.100', 'logging buffered 8192', 'logging trap warnings'],
      run: function (ctx) {
        var hosts = ctx.config.logging.hosts, at = hosts.indexOf(ctx.args.addr);
        if (ctx.negated) { if (at !== -1) hosts.splice(at, 1); } else if (at === -1) hosts.push(ctx.args.addr);
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.logging.buffered', modes: ['global-config'], syntax: 'logging buffered [<number(4096-2147483647):size>]', help: HELP, no: { syntax: 'logging buffered [<number(4096-2147483647):size>]' },
      run: function (ctx) {
        ctx.config.logging.buffered = ctx.negated ? null : (ctx.args.size === undefined ? 4096 : Number(ctx.args.size));
        ctx.configChanged('config');
      }
    },
    levelSpec('console', 'console'),
    levelSpec('monitor', 'monitor'),
    levelSpec('trap', 'trap')
  ];
});