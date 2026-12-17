// src/commands/interface/glbp.js — "glbp <group> ...": GLBP group configuration on a routing interface. [P4-23]
CT.define('commands/interface/glbp', [], function () {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var SCOPE = { ifKinds: ['routed', 'subif', 'svi'], needL3For: ['svi'] };
  var GROUP = '<number(0-1023):group> ';
  var HELP = {
    glbp: 'Gateway Load Balancing Protocol interface commands', '<number(0-1023):group>': 'Group number', ip: 'Enable group and set the virtual IP address', '<ipv4:vip>': 'Virtual IP address',
    priority: 'Priority level', '<number(1-255):priority>': 'Priority value', preempt: 'Overthrow lower priority designated routers', delay: 'Delay before preempting', minimum: 'Delay at least this long',
    '<number(0-3600):delay>': 'Seconds', 'load-balancing': 'Load balancing method', 'round-robin': 'Round robin load balancing', weighted: 'Weighted load balancing', 'host-dependent': 'Load balancing depends on source MAC',
    timers: 'Adjust GLBP timers', '<number(1-60):hello>': 'Hello interval in seconds', '<number(2-180):hold>': 'Hold time in seconds', authentication: 'Authentication method', text: 'Plain text authentication',
    '<word:key>': 'Plain text authentication string', name: 'Redundancy name', '<word:name>': 'Redundancy name string',
    weighting: 'Gateway weighting and tracking', '<number(1-254):value>': 'Weighting value', lower: 'Weighting lower threshold', '<number(1-254):lower>': 'Lower threshold', upper: 'Weighting upper threshold',
    '<number(1-254):upper>': 'Upper threshold', track: 'Track an object', '<number(1-1000):obj>': 'Tracked object number', decrement: 'Weighting decrement', '<number(1-254):dec>': 'Decrement value'
  };

  function newGroup() { return { ip: null, priority: 100, preempt: false, delay: 0, hello: 3, hold: 10, auth: null, name: null, balancing: 'round-robin', weight: { value: 100, lower: 1, upper: null }, tracks: [] }; }

  function each(ctx, fn, create) {
    var group = Number(ctx.args.group);
    ctx.modeContext.interfaces.forEach(function (name) {
      var node = ctx.config.interfaces[name].glbp;
      if (!node) return;
      if (!node.groups[group] && create) node.groups[group] = newGroup();
      if (node.groups[group]) fn(node.groups[group], node, group);
    });
    ctx.configChanged('config');
  }

  function renderLines(ifc) {
    var node = ifc.glbp;
    if (!node) return [];
    var out = [];
    Object.keys(node.groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (g) {
      var s = node.groups[g], p = ' glbp ' + g + ' ';
      if (s.ip) out.push(p + 'ip ' + s.ip);
      if (s.auth) out.push(p + 'authentication text ' + s.auth);
      if (s.hello !== 3 || s.hold !== 10) out.push(p + 'timers ' + s.hello + ' ' + s.hold);
      if (s.priority !== 100) out.push(p + 'priority ' + s.priority);
      if (s.preempt) out.push(p + 'preempt' + (s.delay ? ' delay minimum ' + s.delay : ''));
      if (s.weight.value !== 100 || s.weight.lower !== 1 || s.weight.upper !== null) out.push(p + 'weighting ' + s.weight.value + (s.weight.lower !== 1 ? ' lower ' + s.weight.lower : '') + (s.weight.upper !== null ? ' upper ' + s.weight.upper : ''));
      s.tracks.forEach(function (t) { out.push(p + 'weighting track ' + t.id + (t.decrement === 10 ? '' : ' decrement ' + t.decrement)); });
      if (s.balancing !== 'round-robin') out.push(p + 'load-balancing ' + s.balancing);
      if (s.name) out.push(p + 'name ' + s.name);
    });
    return out;
  }

  function spec(id, syntax, noSyntax, extra) {
    return Object.assign({ id: id, modes: MODES, scope: SCOPE, syntax: syntax, help: HELP, no: { syntax: noSyntax } }, extra);
  }

  return [
    spec('if.glbp.ip', 'glbp ' + GROUP + 'ip <ipv4:vip>', 'glbp ' + GROUP + 'ip [<ipv4:vip>]', {
      render: { section: 'interface', order: 54, lines: renderLines },
      examples: ['interface GigabitEthernet0/0\n glbp 1 ip 10.0.0.254\n glbp 1 authentication text secret\n glbp 1 timers 1 4\n glbp 1 priority 110\n glbp 1 preempt delay minimum 30\n glbp 1 weighting 120 lower 90 upper 110\n glbp 1 weighting track 1 decrement 30\n glbp 1 load-balancing host-dependent\n glbp 1 name WEB'],
      run: function (ctx) {
        if (ctx.negated) { each(ctx, function (s, node, g) { delete node.groups[g]; }, false); return; }
        each(ctx, function (s) { s.ip = ctx.args.vip; }, true);
      }
    }),
    spec('if.glbp.priority', 'glbp ' + GROUP + 'priority <number(1-255):priority>', 'glbp ' + GROUP + 'priority', {
      run: function (ctx) { each(ctx, function (s) { s.priority = ctx.negated ? 100 : ctx.args.priority; }, !ctx.negated); }
    }),
    spec('if.glbp.preempt', 'glbp ' + GROUP + 'preempt [delay minimum <number(0-3600):delay>]', 'glbp ' + GROUP + 'preempt', {
      run: function (ctx) { each(ctx, function (s) { s.preempt = !ctx.negated; s.delay = ctx.negated || ctx.args.delay === undefined ? 0 : Number(ctx.args.delay); }, !ctx.negated); }
    }),
    spec('if.glbp.load-balancing', 'glbp ' + GROUP + 'load-balancing {round-robin|weighted|host-dependent}:method', 'glbp ' + GROUP + 'load-balancing', {
      run: function (ctx) { each(ctx, function (s) { s.balancing = ctx.negated ? 'round-robin' : ctx.args.method; }, !ctx.negated); }
    }),
    spec('if.glbp.timers', 'glbp ' + GROUP + 'timers <number(1-60):hello> <number(2-180):hold>', 'glbp ' + GROUP + 'timers', {
      run: function (ctx) {
        if (!ctx.negated && ctx.args.hold <= ctx.args.hello) { ctx.out.print('% Hold time must be greater than the hello time'); return; }
        each(ctx, function (s) { s.hello = ctx.negated ? 3 : Number(ctx.args.hello); s.hold = ctx.negated ? 10 : Number(ctx.args.hold); }, !ctx.negated);
      }
    }),
    spec('if.glbp.authentication', 'glbp ' + GROUP + 'authentication text <word:key>', 'glbp ' + GROUP + 'authentication', {
      run: function (ctx) { each(ctx, function (s) { s.auth = ctx.negated ? null : ctx.args.key; }, !ctx.negated); }
    }),
    spec('if.glbp.name', 'glbp ' + GROUP + 'name <word:name>', 'glbp ' + GROUP + 'name', {
      run: function (ctx) { each(ctx, function (s) { s.name = ctx.negated ? null : ctx.args.name; }, !ctx.negated); }
    }),
    spec('if.glbp.weighting', 'glbp ' + GROUP + 'weighting <number(1-254):value> [lower <number(1-254):lower>] [upper <number(1-254):upper>]', 'glbp ' + GROUP + 'weighting', {
      run: function (ctx) {
        var a = ctx.args;
        if (!ctx.negated) {
          var value = Number(a.value), lower = a.lower === undefined ? 1 : Number(a.lower), upper = a.upper === undefined ? null : Number(a.upper);
          if (lower > (upper === null ? value : upper) || (upper !== null && upper > value)) { ctx.out.print('% Invalid weighting thresholds'); return; }
        }
        each(ctx, function (s) { s.weight = ctx.negated ? { value: 100, lower: 1, upper: null } : { value: Number(a.value), lower: a.lower === undefined ? 1 : Number(a.lower), upper: a.upper === undefined ? null : Number(a.upper) }; }, !ctx.negated);
      }
    }),
    spec('if.glbp.weighting.track', 'glbp ' + GROUP + 'weighting track <number(1-1000):obj> [decrement <number(1-254):dec>]', 'glbp ' + GROUP + 'weighting track <number(1-1000):obj>', {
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