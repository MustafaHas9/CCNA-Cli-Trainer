// src/commands/global/ntp.js — "ntp server", "ntp master": clock synchronisation sources. [P4-12]
CT.define('commands/global/ntp', [], function () {
  'use strict';
  var HELP = {
    ntp: 'Configure NTP', server: 'Configure NTP server', '<ipv4:addr>': 'IP address of peer', master: 'Act as NTP master clock',
    '<number(1-15):stratum>': 'Stratum number'
  };

  function lines(tree) {
    var out = tree.ntp.servers.map(function (s) { return 'ntp server ' + s; });
    if (tree.ntp.master !== null) out.push('ntp master' + (tree.ntp.master === 8 ? '' : ' ' + tree.ntp.master));
    return out;
  }

  return [
    {
      id: 'global.ntp.server', modes: ['global-config'], syntax: 'ntp server <ipv4:addr>', help: HELP, no: { syntax: 'ntp server <ipv4:addr>' },
      render: { section: 'ntp', order: 10, lines: lines },
      examples: ['ntp server 10.0.12.1', 'ntp master 3'],
      run: function (ctx) {
        var servers = ctx.config.ntp.servers, at = servers.indexOf(ctx.args.addr);
        if (ctx.negated) { if (at !== -1) servers.splice(at, 1); } else if (at === -1) servers.push(ctx.args.addr);
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.ntp.master', modes: ['global-config'], syntax: 'ntp master [<number(1-15):stratum>]', help: HELP, no: { syntax: 'ntp master [<number(1-15):stratum>]' },
      run: function (ctx) {
        ctx.config.ntp.master = ctx.negated ? null : (ctx.args.stratum === undefined ? 8 : Number(ctx.args.stratum));
        ctx.configChanged('config');
      }
    }
  ];
});