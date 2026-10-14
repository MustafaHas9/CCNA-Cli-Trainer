// src/commands/global/hostname.js — "hostname": set/restore this device's network name. [P1-10]
CT.define('commands/global/hostname', [], function () {
  'use strict';

  var NAME_RE = /^[A-Za-z][A-Za-z0-9-]{0,62}$/;

  return {
    id: 'global.hostname',
    modes: ['global-config'],
    syntax: 'hostname <word:name>',
    help: { hostname: "Set system's network name", '<word:name>': "This system's network name" },
    no: { syntax: 'hostname [<word:name>]' },
    render: { section: 'hostname', order: 0, lines: function (tree) { return ['hostname ' + tree.hostname]; } },
    examples: ['hostname R1'],
    run: function (ctx) {
      if (ctx.negated) {
        ctx.config.hostname = ctx.profile.defaultHostname;
        ctx.configChanged('config');
        return;
      }
      if (!NAME_RE.test(ctx.args.name)) {
        ctx.out.print('% Hostname contains one or more illegal characters.');
        return;
      }
      ctx.config.hostname = ctx.args.name;
      ctx.configChanged('config');
    }
  };
});
