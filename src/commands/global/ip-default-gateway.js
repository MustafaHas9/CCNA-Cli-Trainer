// src/commands/global/ip-default-gateway.js — "ip default-gateway <addr>": a switch's way off its own subnet. [P2-08]
CT.define('commands/global/ip-default-gateway', [], function () {
  'use strict';
  return {
    id: 'global.ip.default-gateway',
    modes: ['global-config'],
    // Only this keyword is switch-only; the shared keywords before it must stay visible on a router.
    altScope: { 'default-gateway': { deviceKinds: ['switch'] } },
    syntax: 'ip default-gateway <ipv4:gateway>',
    help: { ip: 'Global IP configuration subcommands', 'default-gateway': 'Specify default gateway (if not routing IP)', '<ipv4:gateway>': 'IP address of default gateway' },
    no: { syntax: 'ip default-gateway [<ipv4:gateway>]' },
    render: {
      section: 'ip-post', order: 10,
      lines: function (tree) { return tree.ip.defaultGateway ? ['ip default-gateway ' + tree.ip.defaultGateway, '!'] : []; }
    },
    examples: ['ip default-gateway 192.168.1.1'],
    run: function (ctx) {
      ctx.config.ip.defaultGateway = ctx.negated ? null : ctx.args.gateway;
      ctx.configChanged('config');
    }
  };
});
