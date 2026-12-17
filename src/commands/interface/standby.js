// src/commands/interface/standby.js — "standby ...": HSRP group configuration on a router interface. [P4-14]
CT.define('commands/interface/standby', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var SCOPE = { ifKinds: ['routed', 'subif', 'svi'], needL3For: ['svi'] };
  var GROUP = '[<number(0-4095):group>] ';
  var HELP = {
    standby: 'HSRP interface configuration commands', version: 'HSRP version', '1': 'HSRP version 1', '2': 'HSRP version 2', '<number(0-4095):group>': 'group number',
    ip: 'Enable HSRP and set the virtual IP address', '<ipv4:vip>': 'Virtual IP address', priority: 'Priority level', '<number(0-255):priority>': 'Priority value',
    preempt: 'Overthrow lower priority Active routers', delay: 'Wait before preempting', minimum: 'Delay at least this long', '<number(0-3600):delay>': 'Number of seconds',
    timers: 'Hello and hold timers', '<number(1-254):hello>': 'Hello interval in seconds', '<number(2-255):hold>': 'Hold time in seconds',
    authentication: 'Authentication', '<word:key>': 'Plain text authentication string', name: 'Redundancy name string', '<word:name>': 'Redundancy name',
    track: 'Priority tracking', '<number(1-1000):obj>': 'Tracked object number', decrement: 'Priority decrement', '<number(1-255):dec>': 'Decrement value'
  };

  function newGroup() { return { ip: null, priority: 100, preempt: false, delay: null, hello: 3, hold: 10, auth: null, name: null, tracks: [] }; }

  // Runs fn(hsrpNode, group) on every selected interface; group numbers are checked against the version.
  function each(ctx, fn, create) {
    var group = ctx.args.group === undefined ? 0 : Number(ctx.args.group);
    var ok = true;
    ctx.modeContext.interfaces.forEach(function (name) {
      var node = ctx.config.interfaces[name].hsrp;
      if (!node) return;
      if (node.version === 1 && group > 255) { ctx.out.print('% Group number out of range for HSRP version 1'); ok = false; return; }
      if (!node.groups[group] && create) node.groups[group] = newGroup();
      if (node.groups[group]) fn(node.groups[group], node, group);
    });
    if (ok) ctx.configChanged('config');
  }

  function prefix(g) { return ' standby ' + (g === 0 ? '' : g + ' '); }

  function renderLines(ifc) {
    var node = ifc.hsrp;
    if (!node) return [];
    var out = [];
    if (node.version === 2) out.push(' standby version 2');
    Object.keys(node.groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (g) {
      var s = node.groups[g], p = prefix(g);
      if (s.ip) out.push(p + 'ip ' + s.ip);
      if (s.auth) out.push(p + 'authentication ' + s.auth);
      if (s.hello !== 3 || s.hold !== 10) out.push(p + 'timers ' + s.hello + ' ' + s.hold);
      if (s.priority !== 100) out.push(p + 'priority ' + s.priority);
      if (s.preempt) out.push(p + 'preempt' + (s.delay ? ' delay minimum ' + s.delay : ''));
      if (s.name) out.push(p + 'name ' + s.name);
      s.tracks.forEach(function (t) { out.push(p + 'track ' + t.id + (t.decrement === 10 ? '' : ' decrement ' + t.decrement)); });
    });
    return out;
  }

  function spec(id, syntax, noSyntax, extra) {
    return Object.assign({ id: id, modes: MODES, scope: SCOPE, syntax: syntax, help: HELP, no: { syntax: noSyntax } }, extra);
  }

  return [
    spec('if.standby.version', 'standby version {1|2}:version', 'standby version', {
      render: { section: 'interface', order: 50, lines: renderLines },
      examples: ['interface GigabitEthernet0/0\n standby version 2\n standby 1 ip 10.0.0.254\n standby 1 timers 1 4\n standby 1 priority 110\n standby 1 preempt delay minimum 30\n standby 1 name WEB\n standby 1 authentication secret\n standby 2 ip 10.0.0.253\n standby 2 track 1 decrement 20'],
      run: function (ctx) {
        ctx.modeContext.interfaces.forEach(function (name) {
          var node = ctx.config.interfaces[name].hsrp;
          if (node) node.version = ctx.negated ? 1 : Number(ctx.args.version);
        });
        ctx.configChanged('config');
      }
    }),
    spec('if.standby.ip', 'standby ' + GROUP + 'ip <ipv4:vip>', 'standby ' + GROUP + 'ip [<ipv4:vip>]', {
      run: function (ctx) { each(ctx, function (s) { s.ip = ctx.negated ? null : ctx.args.vip; }, !ctx.negated); }
    }),
    spec('if.standby.priority', 'standby ' + GROUP + 'priority <number(0-255):priority>', 'standby ' + GROUP + 'priority', {
      run: function (ctx) { each(ctx, function (s) { s.priority = ctx.negated ? 100 : ctx.args.priority; }, !ctx.negated); }
    }),
    spec('if.standby.preempt', 'standby ' + GROUP + 'preempt [delay minimum <number(0-3600):delay>]', 'standby ' + GROUP + 'preempt', {
      run: function (ctx) {
        each(ctx, function (s) { s.preempt = !ctx.negated; s.delay = ctx.negated || ctx.args.delay === undefined ? null : Number(ctx.args.delay); }, !ctx.negated);
      }
    }),
    spec('if.standby.timers', 'standby ' + GROUP + 'timers <number(1-254):hello> <number(2-255):hold>', 'standby ' + GROUP + 'timers', {
      run: function (ctx) {
        if (!ctx.negated && ctx.args.hold <= ctx.args.hello) { ctx.out.print('% Hold time must be greater than the hello time'); return; }
        each(ctx, function (s) { s.hello = ctx.negated ? 3 : Number(ctx.args.hello); s.hold = ctx.negated ? 10 : Number(ctx.args.hold); }, !ctx.negated);
      }
    }),
    spec('if.standby.authentication', 'standby ' + GROUP + 'authentication <word:key>', 'standby ' + GROUP + 'authentication', {
      run: function (ctx) { each(ctx, function (s) { s.auth = ctx.negated ? null : ctx.args.key; }, !ctx.negated); }
    }),
    spec('if.standby.name', 'standby ' + GROUP + 'name <word:name>', 'standby ' + GROUP + 'name', {
      run: function (ctx) { each(ctx, function (s) { s.name = ctx.negated ? null : ctx.args.name; }, !ctx.negated); }
    }),
    spec('if.standby.track', 'standby ' + GROUP + 'track <number(1-1000):obj> [decrement <number(1-255):dec>]', 'standby ' + GROUP + 'track <number(1-1000):obj>', {
      run: function (ctx) {
        each(ctx, function (s) {
          var at = s.tracks.findIndex(function (t) { return t.id === Number(ctx.args.obj); });
          if (ctx.negated) { if (at !== -1) s.tracks.splice(at, 1); return; }
          var entry = { id: Number(ctx.args.obj), decrement: ctx.args.dec === undefined ? 10 : Number(ctx.args.dec) };
          if (at === -1) s.tracks.push(entry); else s.tracks[at] = entry;
        }, !ctx.negated);
      }
    })
  ];
});