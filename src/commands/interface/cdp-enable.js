// src/commands/interface/cdp-enable.js — "cdp enable" / "no cdp enable": CDP on or off for one interface. [P2-07]
CT.define('commands/interface/cdp-enable', [], function () {
  'use strict';
  return {
    id: 'if.cdp.enable',
    modes: ['config-if', 'config-if-range'],
    syntax: 'cdp enable',
    help: { cdp: 'CDP interface subcommands', enable: 'Enable CDP on interface' },
    no: { syntax: 'cdp enable' },
    render: { section: 'interface', order: 80, lines: function (ifc) { return ifc.cdp === false ? [' no cdp enable'] : []; } },
    examples: ['interface GigabitEthernet0/0\n no cdp enable'],
    run: function (ctx) {
      ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].cdp = !ctx.negated; });
      ctx.configChanged('config');
    }
  };
});
