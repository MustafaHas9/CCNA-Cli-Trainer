// src/commands/show/running-config.js — "show running-config": the live, rendered device config. [P1-10]
CT.define('commands/show/running-config', ['model/ifname'], function (ifname) {
  'use strict';
  return [{
    id: 'show.running-config',
    modes: ['priv-exec'],
    syntax: 'show running-config',
    pipe: true,
    help: { 'running-config': 'Current operating configuration' },
    run: function (ctx) { ctx.out.lines(ctx.lab.renderRunning()); }
  }, {
    // The one interface's block, as IOS prints it for "show running-config interface Gi0/0".
    id: 'show.running-config.interface',
    modes: ['priv-exec'],
    syntax: 'show running-config interface <interface:if>',
    pipe: true,
    help: { 'running-config': 'Current operating configuration', interface: 'Show interface configuration', '<interface:if>': 'Interface name' },
    run: function (ctx) {
      var lines = ctx.lab.renderRunning();
      var head = 'interface ' + ctx.args.if;
      var start = lines.indexOf(head);
      if (start === -1) { ctx.out.print('%Interface not found'); return; }
      var block = [];
      for (var i = start; i < lines.length && lines[i] !== '!'; i++) block.push(lines[i]);
      var size = block.join('\n').length + 6;
      ctx.out.lines(['Building configuration...', '', 'Current configuration : ' + size + ' bytes', '!'].concat(block, ['end', '']));
    }
  }];
});
