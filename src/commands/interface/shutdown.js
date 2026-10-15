// src/commands/interface/shutdown.js — "shutdown" / "no shutdown": the interface's admin state. [P1-12]
CT.define('commands/interface/shutdown', [], function () {
  'use strict';
  return {
    id: 'if.shutdown',
    modes: ['config-if', 'config-if-range'],
    syntax: 'shutdown',
    help: { shutdown: 'Shutdown the selected interface' },
    no: { syntax: 'shutdown' },
    render: {
      section: 'interface',
      order: 90,
      lines: function (ifc) { return ifc.shutdown ? [' shutdown'] : []; }
    },
    examples: ['interface GigabitEthernet0/0\n shutdown'],
    run: function (ctx) {
      var shut = !ctx.negated;
      ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].shutdown = shut; });
      ctx.configChanged('admin');
    }
  };
});
