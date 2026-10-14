// src/commands/global/ip-domain-lookup.js — "ip domain-lookup": DNS lookup for unknown EXEC commands. [P1-11]
CT.define('commands/global/ip-domain-lookup', [], function () {
  'use strict';
  return {
    id: 'global.ip-domain-lookup',
    modes: ['global-config'],
    syntax: 'ip domain-lookup',
    help: { ip: 'Global IP configuration subcommands', 'domain-lookup': 'Enable IP Domain Name System hostname translation' },
    no: { syntax: 'ip domain-lookup' },
    render: {
      section: 'ip-global',
      order: 10,
      lines: function (tree) { return tree.ip.domainLookup ? [] : ['no ip domain-lookup']; }
    },
    examples: ['no ip domain-lookup'],
    run: function (ctx) {
      ctx.config.ip.domainLookup = !ctx.negated;
      ctx.configChanged('config');
    }
  };
});
