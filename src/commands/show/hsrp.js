// src/commands/show/hsrp.js — "show standby [brief]" and "show track [N]". [P4-14]
CT.define('commands/show/hsrp', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var MODES = ['user-exec', 'priv-exec'];
  var HELP = { show: 'Show running system information', standby: 'Hot standby protocol information', brief: 'Brief output', track: 'Tracking information', '<number(1-1000):id>': 'Tracked object' };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function elapsed(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60); }

  // Groups that are configured but not running (the interface is down, no address yet) still show, in Init.
  function withInit(ctx) {
    var live = ctx.lab.hsrpGroups().slice();
    var have = {};
    live.forEach(function (r) { have[r.iface + '|' + r.group] = true; });
    modelConfig.listInterfaceNames(ctx.profile).forEach(function (name) {
      var node = ctx.config.interfaces[name].hsrp;
      if (!node) return;
      Object.keys(node.groups).forEach(function (g) {
        var cfg = node.groups[g];
        if (have[name + '|' + g] || !cfg.ip) return;
        var n = Number(g);
        var hex = function (v, w) { var s = v.toString(16); while (s.length < w) s = '0' + s; return s; };
        var v2 = node.version === 2;
        live.push({ iface: name, group: n, version: v2 ? 2 : 1, state: 'Init', changes: 0, lastChange: ctx.clock.now(), vip: cfg.ip,
          vmac: v2 ? '0000.0c9f.f' + hex(n, 3) : '0000.0c07.ac' + hex(n, 2), priority: cfg.priority, configured: cfg.priority, active: null, standby: null, down: [] });
      });
    });
    return live;
  }

  function sorted(ctx) {
    return withInit(ctx).sort(function (a, b) {
      var ia = modelConfig.listInterfaceNames(ctx.profile).indexOf(a.iface), ib = modelConfig.listInterfaceNames(ctx.profile).indexOf(b.iface);
      return ia !== ib ? ia - ib : a.group - b.group;
    });
  }

  // "expires in 9.424 sec": a hold timer that is refreshed by every hello.
  function expires(ctx, hold, hello) {
    var left = hold - ((ctx.clock.now() % (hello * 1000)) / 1000);
    return left.toFixed(3);
  }

  function describe(ctx, who, cfg) {
    if (!who) return 'unknown';
    if (who.local) return 'local';
    return who.ip + ', priority ' + who.priority + ' (expires in ' + expires(ctx, cfg.hold, cfg.hello) + ' sec)';
  }

  function detail(ctx) {
    var out = [];
    sorted(ctx).forEach(function (r) {
      var cfg = ctx.config.interfaces[r.iface].hsrp.groups[r.group];
      out.push(r.iface + ' - Group ' + r.group + (r.version === 2 ? ' (version 2)' : ''));
      out.push('  State is ' + r.state);
      out.push('    ' + r.changes + ' state change' + (r.changes === 1 ? '' : 's') + ', last state change ' + elapsed(ctx.clock.now() - r.lastChange));
      out.push('  Virtual IP address is ' + r.vip);
      if (r.state === 'Active') out.push('  Active virtual MAC address is ' + r.vmac);
      out.push('    Local virtual MAC address is ' + r.vmac + ' (v' + r.version + ' default)');
      out.push('  Hello time ' + cfg.hello + ' sec, hold time ' + cfg.hold + ' sec');
      if (r.state === 'Active' || r.state === 'Standby') out.push('    Next hello sent in ' + (cfg.hello - ((ctx.clock.now() % (cfg.hello * 1000)) / 1000)).toFixed(3) + ' secs');
      if (cfg.auth) out.push('  Authentication text "' + cfg.auth + '"');
      out.push(cfg.preempt ? '  Preemption enabled' + (cfg.delay ? ', delay min ' + cfg.delay + ' secs' : '') : '  Preemption disabled');
      out.push('  Active router is ' + describe(ctx, r.active, cfg));
      out.push('  Standby router is ' + describe(ctx, r.standby, cfg));
      out.push('  Priority ' + r.priority + ' (configured ' + r.configured + ')');
      cfg.tracks.forEach(function (t) { out.push('    Track object ' + t.id + ' state ' + (r.down.indexOf(t.id) === -1 ? 'Up' : 'Down') + ' decrement ' + t.decrement); });
      out.push('  Group name is "' + (cfg.name || 'hsrp-' + ifname.short(r.iface, ctx.profile) + '-' + r.group) + '" (' + (cfg.name ? 'cfgd' : 'default') + ')');
    });
    ctx.out.lines(out);
  }

  function brief(ctx) {
    var out = ['                     P indicates configured to preempt.', '                     |',
      'Interface   Grp  Pri P State   Active          Standby         Virtual IP'];
    sorted(ctx).forEach(function (r) {
      var cfg = ctx.config.interfaces[r.iface].hsrp.groups[r.group];
      function who(x) { return x ? (x.local ? 'local' : x.ip) : 'unknown'; }
      out.push(text.padRight(ifname.short(r.iface, ctx.profile), 12) + text.padRight(r.group, 5) + text.padLeft(r.priority, 3) + ' ' + (cfg.preempt ? 'P' : ' ') + ' ' +
        text.padRight(r.state, 8) + text.padRight(who(r.active), 16) + text.padRight(who(r.standby), 16) + r.vip);
    });
    ctx.out.lines(out);
  }

  function track(ctx) {
    var out = [];
    ctx.config.tracks.filter(function (t) { return ctx.args.id === undefined || t.id === Number(ctx.args.id); }).forEach(function (t) {
      var s = ctx.lab.trackState(t.id);
      out.push('Track ' + t.id, '  Interface ' + t.iface + ' line-protocol', '  Line protocol is ' + (s.up ? 'Up' : 'Down'));
      var users = [];
      modelConfig.listInterfaceNames(ctx.profile).forEach(function (n) {
        var node = ctx.config.interfaces[n].hsrp;
        if (!node) return;
        Object.keys(node.groups).forEach(function (g) { if (node.groups[g].tracks.some(function (x) { return x.id === t.id; })) users.push('    HSRP ' + n + ' ' + g); });
      });
      if (users.length) out.push('  Tracked by:'); users.forEach(function (u) { out.push(u); });
    });
    ctx.out.lines(out);
  }

  return [
    { id: 'show.standby', modes: MODES, altScope: { standby: ROUTER }, syntax: 'show standby', pipe: true, help: HELP, run: detail },
    { id: 'show.standby.brief', modes: MODES, altScope: { standby: ROUTER }, syntax: 'show standby brief', pipe: true, help: HELP, run: brief },
    { id: 'show.track', modes: MODES, altScope: { track: ROUTER }, syntax: 'show track [<number(1-1000):id>]', pipe: true, help: HELP, run: track }
  ];
});