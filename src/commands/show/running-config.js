// src/commands/show/running-config.js — "show running-config": the live, rendered device config. [P1-10]
CT.define('commands/show/running-config', [], function () {
  'use strict';
  return {
    id: 'show.running-config',
    modes: ['priv-exec'],
    syntax: 'show running-config',
    pipe: true,
    help: { 'running-config': 'Current operating configuration' },
    run: function (ctx) { ctx.out.lines(ctx.lab.renderRunning()); }
  };
});
