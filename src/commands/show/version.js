// src/commands/show/version.js — "show version": profile boilerplate plus live hostname/uptime. [P1-09]
CT.define('commands/show/version', ['util/time'], function (time) {
  'use strict';
  return {
    id: 'show.version',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show version',
    pipe: true,
    help: { version: 'System hardware and software status' },
    run: function (ctx) {
      var hostname = ctx.config.hostname;
      var uptime = time.uptime(ctx.clock.now());
      var lines = ctx.profile.showVersion.map(function (line) {
        return line.replace('{{hostname}}', hostname).replace('{{uptime}}', uptime)
          .replace('{{baseMacColon}}', ctx.profile.baseMacColon || '');
      });
      ctx.out.lines(lines);
    }
  };
});
