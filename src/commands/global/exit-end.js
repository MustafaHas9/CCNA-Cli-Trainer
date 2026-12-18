// src/commands/global/exit-end.js — "exit" (pop one config level) and "end" (leave config entirely). [P1-08]
// A file may export an array of closely related specs instead of a single one; app/plugins.js
// flattens it. Both commands trigger %SYS-5-CONFIG_I only when they leave config mode entirely
// (i.e. "exit" from global config, or "end"/Ctrl-Z from any config level).
CT.define('commands/global/exit-end', [], function () {
  'use strict';

  var CONFIG_MODES = ['global-config', 'config-if', 'config-if-range', 'config-line', 'config-vlan', 'config-router', 'config-rtr', 'config-std-nacl', 'config-ext-nacl', 'config-dhcp', 'config-track', 'config-server-tacacs', 'config-radius-server', 'config-cmap', 'config-pmap', 'config-pmap-c', 'config-router-eigrp', 'config-router-bgp'];
  var SYS_CONFIG_I = '%SYS-5-CONFIG_I: Configured from console by console';

  return [
    {
      id: 'global.exit',
      modes: CONFIG_MODES,
      syntax: 'exit',
      help: { exit: 'Exit from configure mode' },
      run: function (ctx) {
        var was = ctx.session.isInConfig();
        ctx.exitMode();
        if (was && !ctx.session.isInConfig()) ctx.log(SYS_CONFIG_I);
      }
    },
    {
      id: 'global.end',
      modes: CONFIG_MODES,
      syntax: 'end',
      help: { end: 'Exit from configure mode' },
      run: function (ctx) {
        var was = ctx.session.isInConfig();
        ctx.endConfig();
        if (was) ctx.log(SYS_CONFIG_I);
      }
    }
  ];
});
