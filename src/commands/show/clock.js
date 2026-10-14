// src/commands/show/clock.js — "show clock": the PT boot-clock readout. [P1-09]
CT.define('commands/show/clock', ['util/time'], function (time) {
  'use strict';
  return {
    id: 'show.clock',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show clock',
    help: { clock: 'Display the system clock' },
    run: function (ctx) { ctx.out.print(time.ptClock(ctx.clock.now())); }
  };
});
