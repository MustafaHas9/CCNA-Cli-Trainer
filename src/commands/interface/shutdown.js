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
      ctx.modeContext.interfaces.forEach(function (name) {
        ctx.config.interfaces[name].shutdown = shut;
        // Shutting an err-disabled port is how it is reset (then no shutdown brings it back).
        if (shut && ctx.device.runtime.errdisabled) delete ctx.device.runtime.errdisabled[name];
        if (shut && ctx.device.runtime.portSec && ctx.device.runtime.portSec[name]) ctx.device.runtime.portSec[name].rejected = {};
      });
      ctx.configChanged('admin');
    }
  };
});
