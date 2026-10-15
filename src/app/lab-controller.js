// src/app/lab-controller.js — the change pipeline: config change -> derive -> diff -> console messages, the
// per-device ctx.lab facade, and reload/boot orchestration (ARCHITECTURE §4.5, §5.3, §6.13, §9.3). [P1-12, P1-13, P2-04]
CT.define('app/lab-controller', ['sim/derive', 'sim/events', 'engine/running-config', 'engine/config-loader', 'model/config'], function (derive, events, runningConfig, configLoader, modelConfig) {
  'use strict';

  // How long a reloading device stays down: its peers see the link drop, then come back up.
  var BOOT_MS = 3000;

  // createLab(lab, registry, clock) -> { forDevice(id) -> { lab, hooks }, attach(id, session) }.
  // A change on one device is diffed across the whole lab: the device's own messages join the burst of the
  // command that caused them, everyone else's (and anything delayed) is delivered later through session.deliver.
  // Without a clock (single device, no peers) nothing is ever scheduled.
  function createLab(lab, registry, clock) {
    var prev = derive.deriveLab(lab);
    var sessions = {};

    function specsList() { return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; }); }

    function later(id, text, delayMs) {
      if (!clock || !sessions[id]) return;
      clock.schedule(delayMs, function () { sessions[id].deliver(text); });
    }

    // opts: { source, log } the device whose command changed things; { quiet } a rebooting device says nothing;
    // { boot } a device that just finished booting.
    function publish(opts) {
      var next = derive.deriveLab(lab);
      Object.keys(lab.devices).forEach(function (id) {
        if (id === opts.quiet) return;
        var dev = lab.devices[id];
        events.diffDevice(prev[id], next[id], modelConfig.listInterfaceNames(dev.profile), id === opts.boot).forEach(function (e) {
          if (id === opts.source && e.delayMs === 0 && opts.log) opts.log(e.text);
          else later(id, e.text, e.delayMs);
        });
      });
      prev = next;
    }

    function forDevice(id) {
      var device = lab.devices[id];
      function renderedBody() { return runningConfig.renderBody(device.profile, device.running, specsList()).join('\n'); }

      var facade = {
        renderRunning: function () { return runningConfig.render(device.profile, device.running, specsList()); },
        derived: function () { return derive.deriveLab(lab)[id]; },
        iface: function (name) { return derive.deriveLab(lab)[id][name]; },

        // NVRAM (ARCHITECTURE §5.4, §15): startupText is stored and replayed as plain text, never re-rendered.
        isModified: function () { return device.startupText !== renderedBody(); },
        saveStartup: function () { device.startupText = renderedBody(); },
        eraseStartup: function () { device.startupText = null; },
        // "copy startup-config running-config": replay onto the current tree, no reset (a merge).
        mergeStartupIntoRunning: function () {
          if (!device.startupText) return { errors: [] };
          var result = configLoader.replay(device, device.startupText, registry);
          prev = derive.deriveLab(lab);
          return result;
        },
        // "reload": the device goes down (its peers are told), comes back with a fresh tree plus startupText,
        // and announces its own ports once the boot time has passed.
        reload: function () {
          device.runtime.state = 'booting';
          device.running = modelConfig.createDefaultTree(device.profile);
          // 'all-up': a saved config omits "shutdown" for ports that were up, so absence means up (ARCH §5.4).
          if (device.startupText) configLoader.replay(device, device.startupText, registry, { baseline: 'all-up' });
          publish({ quiet: id });
          function finish() {
            device.runtime.state = 'running';
            publish({ boot: id });
          }
          if (clock) clock.schedule(BOOT_MS, finish); else finish();
        }
      };

      function configChanged(dev, kind, log) { publish({ source: id, log: log }); }

      return { lab: facade, hooks: { configChanged: configChanged } };
    }

    return { forDevice: forDevice, attach: function (id, session) { sessions[id] = session; } };
  }

  // Single-device convenience (the Phase 1 sandbox): create(device, registry) -> { lab, hooks }.
  function create(device, registry) {
    var single = { devices: {}, links: [], layout: {}, nextIds: { device: 2, link: 1 }, version: 0 };
    single.devices[device.id] = device;
    return createLab(single, registry, null).forDevice(device.id);
  }

  return { create: create, createLab: createLab, BOOT_MS: BOOT_MS };
});
