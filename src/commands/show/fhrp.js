// src/commands/show/fhrp.js — "show vrrp [brief]" and "show glbp [brief]". [P4-23]
CT.define('commands/show/fhrp', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var MODES = ['user-exec', 'priv-exec'];
  var HELP = { show: 'Show running system information', vrrp: 'VRRP information', glbp: 'GLBP information', brief: 'Brief output' };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function elapsed(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function sorted(ctx, proto) {
    var order = modelConfig.listInterfaceNames(ctx.profile);
    return ctx.lab.fhrpGroups(proto).slice().sort(function (a, b) {
      var ia = order.indexOf(a.iface), ib = order.indexOf(b.iface);
      return ia !== ib ? ia - ib : a.group - b.group;
    });
  }
  function cfgOf(ctx, r) { return ctx.config.interfaces[r.iface][r.proto].groups[r.group]; }
  function timesText(ms) { return (ms / 1000).toFixed(3); }

  // ---- VRRP ----
  function skewMs(priority) { return Math.floor((256 - priority) * 1000 / 256); }

  function vrrpBrief(ctx) {
    var out = ['Interface          Grp Pri Time  Own Pre State   Master addr     Group addr'];
    sorted(ctx, 'vrrp').forEach(function (r) {
      var cfg = cfgOf(ctx, r);
      var master = r.master ? r.master.ip : 'unknown';
      out.push(text.padRight(ifname.short(r.iface, ctx.profile), 19) + text.padRight(r.group, 4) + text.padRight(r.priority, 4) + text.padRight(3 * cfg.adv * 1000 + skewMs(r.priority), 6) +
        text.padRight(r.owner ? 'Y' : '', 4) + text.padRight(cfg.preempt ? 'Y' : 'N', 4) + text.padRight(r.state, 8) + text.padRight(master, 16) + r.vip);
    });
    ctx.out.lines(out);
  }

  function vrrpDetail(ctx) {
    var out = [];
    sorted(ctx, 'vrrp').forEach(function (r) {
      var cfg = cfgOf(ctx, r);
      out.push(r.iface + ' - Group ' + r.group);
      if (cfg.desc) out.push('  ' + cfg.desc);
      out.push('  State is ' + r.state);
      out.push('  Virtual IP address is ' + r.vip);
      out.push('  Virtual MAC address is ' + r.vmac);
      out.push('  Advertisement interval is ' + timesText(cfg.adv * 1000) + ' sec');
      out.push(cfg.preempt ? '  Preemption enabled' + (cfg.delay ? ', delay min ' + cfg.delay + ' secs' : '') : '  Preemption disabled');
      if (cfg.auth) out.push('  Authentication text "' + cfg.auth + '"');
      out.push('  Priority is ' + r.priority);
      cfg.tracks.forEach(function (t) { out.push('    Track object ' + t.id + ' state ' + (r.down.indexOf(t.id) === -1 ? 'Up' : 'Down') + ' decrement ' + t.decrement); });
      out.push('  Master Router is ' + (r.master ? r.master.ip + (r.master.local ? ' (local)' : '') + ', priority is ' + r.master.priority : 'unknown'));
      out.push('  Master Advertisement interval is ' + timesText(cfg.adv * 1000) + ' sec');
      out.push('  Master Down interval is ' + timesText(3 * cfg.adv * 1000 + skewMs(r.priority)) + ' sec');
      out.push('');
    });
    ctx.out.lines(out);
  }

  // ---- GLBP ----
  function who(x) { return x ? (x.local ? 'local' : x.ip) : 'unknown'; }

  function glbpBrief(ctx) {
    var out = ['Interface   Grp  Fwd Pri State    Address         Active router   Standby router'];
    sorted(ctx, 'glbp').forEach(function (r) {
      var head = text.padRight(ifname.short(r.iface, ctx.profile), 12) + text.padRight(r.group, 5);
      out.push(head + text.padRight('-', 4) + text.padRight(r.priority, 4) + text.padRight(r.state, 9) + text.padRight(r.vip, 16) + text.padRight(who(r.active), 16) + (r.standby ? who(r.standby) : 'unknown'));
      (r.forwarders || []).forEach(function (f) {
        out.push(head + text.padRight(f.num, 4) + text.padRight('-', 4) + text.padRight(f.local ? 'Active' : 'Listen', 9) + text.padRight(f.mac, 16) + text.padRight(f.local ? 'local' : f.ip, 16) + '-');
      });
    });
    ctx.out.lines(out);
  }

  function glbpDetail(ctx) {
    var out = [];
    sorted(ctx, 'glbp').forEach(function (r) {
      var cfg = cfgOf(ctx, r);
      var upper = cfg.weight.upper === null ? cfg.weight.value : cfg.weight.upper;
      out.push(r.iface + ' - Group ' + r.group);
      out.push('  State is ' + r.state);
      out.push('    ' + plural(r.changes, 'state change') + ', last state change ' + elapsed(ctx.clock.now() - r.lastChange));
      out.push('  Virtual IP address is ' + r.vip);
      out.push('  Hello time ' + cfg.hello + ' sec, hold time ' + cfg.hold + ' sec');
      out.push('  Redirect time 600 sec, forwarder time-out 14400 sec');
      out.push(cfg.preempt ? '  Preemption enabled, min delay ' + cfg.delay + ' sec' : '  Preemption disabled');
      out.push('  Active is ' + (r.active ? (r.active.local ? 'local' : r.active.ip + ', priority ' + r.active.priority) : 'unknown'));
      out.push('  Standby is ' + (r.standby ? (r.standby.local ? 'local' : r.standby.ip + ', priority ' + r.standby.priority) : 'unknown'));
      out.push('  Priority ' + r.priority + ' (' + (cfg.priority === 100 ? 'default' : 'configured') + ')');
      out.push('  Weighting ' + r.weight + ' (configured ' + cfg.weight.value + '), thresholds: lower ' + cfg.weight.lower + ', upper ' + upper);
      cfg.tracks.forEach(function (t) { out.push('    Track object ' + t.id + ' state ' + (r.down.indexOf(t.id) === -1 ? 'Up' : 'Down') + ' decrement ' + t.decrement); });
      if (cfg.auth) out.push('  Authentication text "' + cfg.auth + '"');
      out.push('  Load balancing: ' + cfg.balancing);
      if (cfg.name) out.push('  Group name is "' + cfg.name + '" (configured)');
      out.push('  Group members:');
      (r.members || []).forEach(function (m) { out.push('    ' + m.mac + ' (' + m.ip + ')' + (m.local ? ' local' : '')); });
      var active = (r.forwarders || []).filter(function (f) { return f.local; }).length;
      out.push('  There ' + ((r.forwarders || []).length === 1 ? 'is 1 forwarder' : 'are ' + (r.forwarders || []).length + ' forwarders') + ' (' + active + ' active)');
      (r.forwarders || []).forEach(function (f) {
        out.push('  Forwarder ' + f.num);
        out.push('    State is ' + (f.local ? 'Active' : 'Listen'));
        out.push('    MAC address is ' + f.mac + ' (' + (f.local ? 'default' : 'learnt') + ')');
        out.push('    Owner ID is ' + f.id);
        out.push('    Redirection enabled');
        out.push('    Preemption enabled, min delay 30 sec');
        out.push('    Active is ' + (f.local ? 'local' : f.ip + ' (primary)') + ', weighting ' + f.weight);
      });
      out.push('');
    });
    ctx.out.lines(out);
  }

  function spec(id, syntax, run) { return { id: id, modes: MODES, altScope: { vrrp: ROUTER, glbp: ROUTER }, syntax: syntax, pipe: true, help: HELP, run: run }; }

  return [
    spec('show.vrrp', 'show vrrp', vrrpDetail),
    spec('show.vrrp.brief', 'show vrrp brief', vrrpBrief),
    spec('show.glbp', 'show glbp', glbpDetail),
    spec('show.glbp.brief', 'show glbp brief', glbpBrief)
  ];
});