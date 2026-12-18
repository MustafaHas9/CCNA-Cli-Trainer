// src/commands/show/qos.js - "show class-map", "show policy-map" and "show policy-map interface". [P4-26]
CT.define('commands/show/qos', ['model/qos', 'model/config'], function (qos, modelConfig) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var ALT = { 'class-map': { deviceKinds: ['router'] }, 'policy-map': { deviceKinds: ['router'] } };
  var H = { show: 'Show running system information', 'class-map': 'Show QoS Class Map', 'policy-map': 'Show QoS Policy Map', '<word:name>': 'Class Map name', interface: 'Show describing policy-map attached to interface', '<interface:if>': 'Interface name', input: 'Show input policy-map', output: 'Show output policy-map' };

  function classMapLines(c, id) {
    var out = [' Class Map ' + c.type + ' ' + c.name + ' (id ' + id + ')'];
    if (!c.matches.length) out.push('   Match none');
    c.matches.forEach(function (m) { out.push('   Match ' + qos.showMatch(m)); });
    out.push(' ');
    return out;
  }

  function showClassMaps(ctx) {
    var list = ctx.config.qos.classMaps.slice();
    if (ctx.args.name) list = list.filter(function (c) { return c.name === ctx.args.name; });
    if (ctx.args.name && !list.length) { ctx.out.print('Class Map ' + ctx.args.name + ' does not exist'); return; }
    var out = [];
    ctx.config.qos.classMaps.forEach(function (c, i) { if (list.indexOf(c) !== -1) out = out.concat(classMapLines(c, c.name === 'class-default' ? 0 : i + 1)); });
    ctx.out.lines(out);
  }

  function policyLines(p) {
    var out = ['  Policy Map ' + p.name];
    p.classes.forEach(function (c) {
      out.push('    Class ' + c.name);
      qos.actionKeys(c.actions).forEach(function (k) { out.push('      ' + qos.showAction(k, c.actions[k])); });
    });
    return out;
  }

  function showPolicyMaps(ctx) {
    var list = ctx.config.qos.policyMaps;
    if (ctx.args.name) list = list.filter(function (p) { return p.name === ctx.args.name; });
    if (ctx.args.name && !list.length) { ctx.out.print('Policy Map ' + ctx.args.name + ' does not exist'); return; }
    var out = [];
    list.forEach(function (p) { out = out.concat(policyLines(p)); });
    ctx.out.lines(out);
  }

  // The counters are all zero: the simulator does not push traffic through the classes.
  function classStats(c, cmap, p, key) {
    var out = ['', '    Class-map: ' + c.name + ' (' + (cmap ? cmap.type : 'match-all') + ')', '      0 packets, 0 bytes', '      5 minute offered rate 0000 bps, drop rate 0000 bps'];
    out.push('      Match: ' + (cmap && cmap.matches.length ? qos.showMatch(cmap.matches[0]) : 'none'));
    if (cmap) cmap.matches.slice(1).forEach(function (m) { out.push('      Match: ' + qos.showMatch(m)); });
    qos.actionKeys(c.actions).forEach(function (k) {
      var t = c.actions[k];
      var m;
      if (k === 'priority') { m = /(\d+)$/.exec(t); out.push(t.indexOf('percent') !== -1 ? '      Priority: ' + m[1] + '% (' + m[1] + ' kbps), burst bytes 0, b/w exceed drops: 0' : '      Priority: ' + m[1] + ' kbps, burst bytes ' + Math.round(m[1] * 25) + ', b/w exceed drops: 0'); }
      else if (k === 'bandwidth') { m = /(\d+)$/.exec(t); out.push('      Queueing', '      queue limit 64 packets', '      (queue depth/total drops/no-buffer drops) 0/0/0', '      (pkts output/bytes output) 0/0', '      bandwidth ' + (t.indexOf('percent') !== -1 ? (t.indexOf('remaining') !== -1 ? 'remaining ' : '') + m[1] + '%' : m[1] + ' kbps')); }
      else if (k === 'shape') { m = /(\d+)$/.exec(t); out.push('      Traffic Shaping', '        Average Rate Traffic Shaping', '        Shape 1000 (kbps) Target/Average ' + m[1]); }
      else if (k === 'police') out.push('      police:', '        ' + t.replace('police ', ''), '          conformed 0 packets, 0 bytes; actions:', '            transmit', '          exceeded 0 packets, 0 bytes; actions:', '            drop');
      else if (k === 'set') out.push('      QoS Set', '        ' + t.replace(/^set /, ''), '          Packets marked 0');
    });
    return out;
  }

  function interfaceReport(ctx, name, dirs) {
    var ifc = ctx.config.interfaces[name];
    if (!ifc || !ifc.servicePolicy) return [];
    var out = [];
    dirs.forEach(function (dir) {
      var pname = ifc.servicePolicy[dir];
      if (!pname) return;
      var p = qos.findPolicyMap(ctx.config.qos, pname);
      if (!p) return;
      if (!out.length) out.push(' ' + name + ' ');
      out.push('', '  Service-policy ' + dir + ': ' + p.name);
      p.classes.forEach(function (c) { out = out.concat(classStats(c, qos.findClassMap(ctx.config.qos, c.name), p, dir)); });
    });
    return out;
  }

  function showInterface(ctx) {
    var dirs = ctx.args.dir ? [ctx.args.dir] : ['input', 'output'];
    var names = ctx.args.if ? [ctx.args.if] : modelConfig.interfaceNames(ctx.profile, ctx.config);
    var out = [];
    names.forEach(function (n) { var r = interfaceReport(ctx, n, dirs); if (r.length) out = out.concat(out.length ? [' '] : [], r, ['']); });
    ctx.out.lines(out);
  }

  return [
    { id: 'show.class-map', modes: MODES, altScope: ALT, syntax: 'show class-map [<word:name>]', pipe: true, help: H, run: showClassMaps },
    { id: 'show.policy-map', modes: MODES, altScope: ALT, syntax: 'show policy-map [<word:name>]', pipe: true, help: H, run: showPolicyMaps },
    { id: 'show.policy-map.interface', modes: MODES, altScope: ALT, syntax: 'show policy-map interface [<interface:if>] [{input|output}:dir]', pipe: true, help: H, run: showInterface }
  ];
});