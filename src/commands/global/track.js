// src/commands/global/track.js — "track <id> interface <if> line-protocol": a tracked object that HSRP can follow. [P4-14]
CT.define('commands/global/track', [], function () {
  'use strict';
  var SYNTAX = 'track <number(1-1000):id> interface <interface:if> line-protocol';
  var ROUTER = { deviceKinds: ['router'] };

  return [{
    id: 'global.track.interface', modes: ['global-config'], scope: ROUTER, syntax: SYNTAX,
    help: {
      track: 'Tracking configuration', '<number(1-1000):id>': 'Tracked object', interface: 'Select an interface to track', '<interface:if>': 'Interface name',
      'line-protocol': 'Track interface line-protocol'
    },
    no: { syntax: 'track <number(1-1000):id>' },
    render: {
      section: 'track', order: 10,
      lines: function (tree) { return (tree.tracks || []).map(function (t) { return 'track ' + t.id + ' interface ' + t.iface + ' line-protocol'; }); }
    },
    examples: ['track 1 interface GigabitEthernet0/1 line-protocol'],
    run: function (ctx) {
      var list = ctx.config.tracks;
      var at = list.findIndex(function (t) { return t.id === ctx.args.id; });
      if (ctx.negated) {
        if (at !== -1) list.splice(at, 1);
        ctx.configChanged('config');
        return;
      }
      if (at === -1) list.push({ id: ctx.args.id, iface: ctx.args.if }); else list[at].iface = ctx.args.if;
      ctx.configChanged('config');
      ctx.enterMode('config-track', { track: ctx.args.id });
    }
  }];
});