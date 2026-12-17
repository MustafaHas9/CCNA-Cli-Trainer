// src/commands/global/ip-routing.js — "ip routing" on a multilayer switch. [P4-19]
CT.define('commands/global/ip-routing', [], function () {
  'use strict';

  return {
    id: 'global.ip.routing',
    modes: ['global-config'],
    scope: { deviceKinds: ['switch'], l3: true },
    syntax: 'ip routing',
    help: { ip: 'Global IP configuration subcommands', routing: 'Enable IP routing' },
    no: { syntax: 'ip routing' },
    render: { section: 'ip-routing', order: 10, lines: function (tree) { return tree.ipRouting ? ['ip routing'] : []; } },
    examples: ['ip routing'],
    examplesOn: 'l3',
    run: function (ctx) {
      ctx.config.ipRouting = !ctx.negated;
      ctx.configChanged('config');
    }
  };
});