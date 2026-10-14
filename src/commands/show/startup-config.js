// src/commands/show/startup-config.js — "show startup-config": NVRAM contents, printed verbatim. [P1-13]
CT.define('commands/show/startup-config', [], function () {
  'use strict';
  return {
    id: 'show.startup-config',
    modes: ['priv-exec'],
    syntax: 'show startup-config',
    pipe: true,
    help: { 'startup-config': 'Contents of startup configuration' },
    run: function (ctx) {
      if (ctx.device.startupText == null) { ctx.out.print('startup-config is not present'); return; }
      var lines = ctx.device.startupText.split('\n');
      ctx.out.lines(['Using ' + (ctx.device.startupText.length + 1) + ' bytes'].concat(lines));
    }
  };
});
