// src/app/lab-catalog.js — collects the labs, builds one, and grades its tasks.
CT.define('app/lab-catalog', ['app/lab-runtime', 'app/actions', 'challenge/instantiate', 'challenge/engine', 'challenge/view', 'app/lab-progress'], function (labRuntime, actions, instantiateLib, engineLib, viewLib, progressLib) {
  'use strict';

  function collect() {
    var labs = [];
    CT.requireAll('content/labs/').forEach(function (e) { e.exports.forEach(function (l) { labs.push(l); }); });
    return labs.sort(function (a, b) { return a.order - b.order; });
  }

  // Every device after the first needs its own MAC addresses and serial number.
  function identity(i) {
    var n = (0x10 + i).toString(16);
    return { macSeed: '00a0.' + n + '00', baseMac: '00d0.' + n + 'aa.2c00', baseMacColon: ('00:D0:' + n + ':AA:2C:00').toUpperCase(), serial: 'FOC1010LB' + n };
  }

  function presetOf(lab) {
    return {
      id: lab.id,
      devices: lab.devices.map(function (d, i) { return { role: d.name, id: 'lab-' + d.name.toLowerCase(), model: d.model, x: d.x, y: d.y, identity: identity(i) }; }),
      links: lab.links.map(function (l, i) { return { id: 'link-' + (i + 1), a: l[0].split(' '), b: l[1].split(' ') }; })
    };
  }

  // A fresh copy of the lab. Every device starts with its name as hostname, plus the lab's setup lines.
  function instantiate(lab, env) {
    var presets = {};
    presets[lab.id] = presetOf(lab);
    var devices = {};
    lab.devices.forEach(function (d) { devices[d.name] = { config: ['hostname ' + d.name].concat((lab.setup || {})[d.name] || []) }; });
    return instantiateLib.instantiate({ lab: { preset: lab.id, devices: devices } }, { presets: presets, profiles: env.profiles, registry: env.registry });
  }

  // opts: { env, clock, settings, saved (work from app/lab-progress) }
  function open(lab, opts) {
    var inst = instantiate(lab, opts.env);
    var restored = progressLib.restore(inst.lab, opts.saved, opts.env.registry);
    var runtime = labRuntime.create({ lab: inst.lab, registry: opts.env.registry, clock: opts.clock, settings: opts.settings });
    // Let DHCP, HSRP and the like react to the restored configuration.
    if (restored) runtime.entries[0].parts.hooks.configChanged(runtime.entries[0].device, 'config', function () {});
    var view = viewLib.create({
      lab: inst.lab, registry: opts.env.registry, deviceId: inst.deviceId,
      facade: function (role) { return runtime.byRole(role).parts.lab; },
      modeOf: function (role) { return runtime.byRole(role).session.currentModeId(); },
      selected: function () { return null; }
    });
    return { lab: lab, runtime: runtime, view: view, inst: inst };
  }

  function snapshot(open) {
    var snap = actions.topologySnapshot(open.inst.lab);
    var byId = {};
    open.lab.devices.forEach(function (d) { byId[open.inst.deviceId(d.name)] = d; });
    snap.devices.forEach(function (d) {
      var spec = byId[d.id];
      var profile = open.inst.lab.devices[d.id].profile;
      d.kind = profile.icon || (profile.l3 ? 'l3switch' : d.kind);
      d.caption = spec.caption || '';
    });
    snap.links.forEach(function (l) {
      [l.a, l.b].forEach(function (end) { if (byId[end.device].model === 'pc') end.port = ''; });
    });
    snap.zones = open.lab.zones || [];
    return snap;
  }

  // -> one result per config task: { pass, failed: [labels] }; question tasks give null.
  function grade(open, env) {
    var engine = engineLib.create({ rules: env.rules });
    return open.lab.tasks.map(function (task) {
      if (!task.checks) return null;
      var out = engine.run({ checks: task.checks }, open.view);
      return { pass: out.passed, failed: out.results.filter(function (r) { return !r.pass; }).map(function (r) { return r.label; }) };
    });
  }

  return { collect: collect, instantiate: instantiate, open: open, snapshot: snapshot, grade: grade };
});
