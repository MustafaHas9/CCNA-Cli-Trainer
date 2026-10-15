// src/commands/global/cdp-run.js — "cdp run" / "no cdp run": CDP on or off for the whole device. [P2-07]
CT.define('commands/global/cdp-run', [], function () {
  'use strict';
  return {
    id: 'global.cdp.run',
    modes: ['global-config'],
    syntax: 'cdp run',
    help: { cdp: 'Global CDP configuration subcommands', run: 'Enable CDP' },
    no: { syntax: 'cdp run' },
    // IOS-BEHAVIOR §13.3: shown right after the hostname block, only when CDP is off.
    render: { section: 'cdp', order: 10, lines: function (tree) { return tree.cdp.run ? [] : ['no cdp run']; } },
    examples: ['no cdp run'],
    run: function (ctx) {
      ctx.config.cdp.run = !ctx.negated;
      ctx.configChanged('config');
    }
  };
});
