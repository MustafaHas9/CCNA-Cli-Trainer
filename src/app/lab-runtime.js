// src/app/lab-runtime.js — the lab controller plus one console session per device, wired together. [P3-04]
CT.define('app/lab-runtime', ['app/lab-controller', 'app/actions', 'engine/session'], function (labController, actions, session) {
  'use strict';

  // opts: { lab, registry, clock, settings, startMode: { deviceId: mode }, onChange() }
  // -> { controller, entries: [{ id, role, device, session, parts }], byRole(role), viewOpts() }
  function create(opts) {
    var controller = labController.createLab(opts.lab, opts.registry, opts.clock);
    var entries = [];

    Object.keys(opts.lab.devices).forEach(function (id) {
      var device = opts.lab.devices[id];
      var parts = controller.forDevice(id);
      if (opts.onChange) actions.watchLab(parts, opts.onChange);
      var ses = session.create({
        device: device, registry: opts.registry, clock: opts.clock, deviceKind: device.profile.kind,
        lab: parts.lab, hooks: parts.hooks
      });
      controller.attach(id, ses);
      Object.keys(opts.settings || {}).forEach(function (k) { ses.setSetting(k === 'terminalLength' ? 'length' : k, opts.settings[k]); });
      ses.attach({ skipBanner: true, startMode: opts.startMode && opts.startMode[id] });
      entries.push({ id: id, role: device.role, device: device, session: ses, parts: parts });
    });

    function byRole(role) {
      return entries.filter(function (e) { return e.role === role; })[0];
    }

    return { controller: controller, entries: entries, byRole: byRole };
  }

  return { create: create };
});
