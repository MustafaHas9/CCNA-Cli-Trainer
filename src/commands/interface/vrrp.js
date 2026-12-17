// src/commands/interface/vrrp.js — "vrrp <group> ...": VRRP group configuration on a routing interface. [P4-23]
CT.define('commands/interface/vrrp', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var SCOPE = { ifKinds: ['routed', 'subif', 'svi'], needL3For: ['svi'] };
  var GROUP = '<number(1-255):group> ';
  var HELP = {
    vrrp: 'VRRP Interface configuration commands', '<number(1-255):group>': 'Group number', ip: 'Enable VRRP and set the virtual IP address', '<ipv4:vip>': 'VRRP virtual IP address',
    priority: 'Priority of the VRRP group', '<number(1-254):priority>': 'Priority level', preempt: 'Enable preemption of lower priority Master', delay: 'Delay before preempting', minimum: 'Delay at least this long',
    '<number(0-3600):delay>': 'Seconds', timers: 'Set the VRRP timers', advertise: 'Advertisement interval', '<number(1-255):seconds>': 'Advertisement interval in seconds',
    authentication: 'Authentication', text: 'Plain text authentication', '<word:key>': 'Plain text authentication string', description: 'Group specific description', '<line:text>': 'Up to 80 characters describing this VRRP group',
    track: 'Event tracking', '<number(1-1000):obj>': 'Tracked object number', decrement: 'Priority decrement', '<number(1-254):dec>': 'Decrement value'
  };

  function newGroup() { return { ip: null, priority: 100, preempt: true, delay: 0, adv: 1, auth: null, desc: null, tracks: [] }; }

  function each(ctx, fn, create) {
    var group = Number(ctx.args.group);
    ctx.modeContext.interfaces.forEach(function (name) {
      var node = ctx.config.interfaces[name].vrrp;
      if (!node) return;
      if (!node.groups[group] && create) node.groups[group] = newGroup();
      if (node.groups[group]) fn(node.groups[group], node, group);
    });
    ctx.configChanged('config');
  }

  function renderLines(ifc) {
    var node = ifc.vrrp;
    if (!node) return [];
    var out = [];
    Object.keys(node.groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (g) {
      var s = node.groups[g], p = ' vrrp ' + g + ' ';
      if (s.desc) out.push(p + 'description ' + s.desc);
      if (s.ip) out.push(p + 'ip ' + s.ip);
      if (s.auth) out.push(p + 'authentication text ' + s.auth);
      if (s.adv !== 1) out.push(p + 'timers advertise ' + s.adv);
      if (s.priority !== 100) out.push(p + 'priority ' + s.priority);
      if (!s.preempt) out.push(' no vrrp ' + g + ' preempt');
      else if (s.delay) out.push(p + 'preempt delay minimum ' + s.delay);
      s.tracks.forEach(function (t) { out.push(p + 'track ' + t.id + (t.decrement === 10 ? '' : ' decrement ' + t.decrement)); });
    });
    return out;
  }

  function spec(id, syntax, noSyntax, extra) {
    return Object.assign({ id: id, modes: MODES, scope: SCOPE, syntax: syntax, help: HELP, no: { syntax: noSyntax } }, extra);
  }

  return [
    spec('if.vrrp.ip', 'vrrp ' + GROUP + 'ip <ipv4:vip>', 'vrrp ' + GROUP + 'ip [<ipv4:vip>]', {
      render: { section: 'interface', order: 52, lines: renderLines },
      examples: ['interface GigabitEthernet0/0\n vrrp 1 description LAN gateway\n vrrp 1 ip 10.0.0.254\n vrrp 1 authentication text secret\n vrrp 1 timers advertise 5\n vrrp 1 priority 110\n vrrp 1 preempt delay minimum 30\n vrrp 1 track 1 decrement 20\n vrrp 2 ip 10.0.0.253\n no vrrp 2 preempt'],
      run: function (ctx) {
        if (ctx.negated) { each(ctx, function (s, node, g) { delete node.groups[g]; }, false); return; }
        each(ctx, function (s) { s.ip = ctx.args.vip; }, true);
      }
    }),
    spec('if.vrrp.priority', 'vrrp ' + GROUP + 'priority <number(1-254):priority>', 'vrrp ' + GROUP + 'priority', {
      run: function (ctx) { each(ctx, function (s) { s.priority = ctx.negated ? 100 : ctx.args.priority; }, !ctx.negated); }
    }),
    spec('if.vrrp.preempt', 'vrrp ' + GROUP + 'preempt [delay minimum <number(0-3600):delay>]', 'vrrp ' + GROUP + 'preempt', {
      run: function (ctx) {
        each(ctx, function (s) { s.preempt = !ctx.negated; s.delay = ctx.negated || ctx.args.delay === undefined ? 0 : Number(ctx.args.delay); }, true);
      }
    }),
    spec('if.vrrp.timers', 'vrrp ' + GROUP + 'timers advertise <number(1-255):seconds>', 'vrrp ' + GROUP + 'timers advertise', {
      run: function (ctx) { each(ctx, function (s) { s.adv = ctx.negated ? 1 : Number(ctx.args.seconds); }, !ctx.negated); }
    }),
    spec('if.vrrp.authentication', 'vrrp ' + GROUP + 'authentication text <word:key>', 'vrrp ' + GROUP + 'authentication', {
      run: function (ctx) { each(ctx, function (s) { s.auth = ctx.negated ? null : ctx.args.key; }, !ctx.negated); }
    }),
    spec('if.vrrp.description', 'vrrp ' + GROUP + 'description <line:text>', 'vrrp ' + GROUP + 'description', {
      run: function (ctx) { each(ctx, function (s) { s.desc = ctx.negated ? null : ctx.args.text; }, !ctx.negated); }
    }),
    spec('if.vrrp.track', 'vrrp ' + GROUP + 'track <number(1-1000):obj> [decrement <number(1-254):dec>]', 'vrrp ' + GROUP + 'track <number(1-1000):obj>', {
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