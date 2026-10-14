// src/app/lab-controller.js — the change pipeline: config change -> derive -> diff -> syslog,
// plus the ctx.lab facade (single device; ARCHITECTURE §5.3, §6.13) and reload orchestration
// (ARCHITECTURE §4.5). [P1-12, P1-13]
CT.define('app/lab-controller', ['sim/derive', 'sim/events', 'engine/running-config', 'engine/config-loader', 'model/config'], function (derive, events, runningConfig, configLoader, modelConfig) {
  'use strict';

  // create(device, registry) -> { lab, hooks }. `lab` is passed as session.create's opts.lab;
  // `hooks.configChanged` is called by ctx.configChanged() with a `log` callback that feeds the
  // calling session's own pending-message queue (so Phase 1's delay-0 events land in the same
  // command's burst, per IOS-BEHAVIOR §11.2).
  function create(device, registry) {
    var order = modelConfig.listInterfaceNames(device.profile);
    var prevDerived = derive.deriveDevice(device);

    function specsList() { return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; }); }
    function renderedBody() { return runningConfig.renderBody(device.profile, device.running, specsList()).join('\n'); }

    var lab = {
      renderRunning: function () { return runningConfig.render(device.profile, device.running, specsList()); },
      derived: function () { return derive.deriveDevice(device); },
      iface: function (name) { return derive.deriveInterface(device.running.interfaces[name]); },

      // NVRAM (ARCHITECTURE §5.4, §15): startupText is stored and replayed as plain text, never re-rendered.
      isModified: function () { return device.startupText !== renderedBody(); },
      saveStartup: function () { device.startupText = renderedBody(); },
      eraseStartup: function () { device.startupText = null; },
      // "copy startup-config running-config": replay onto the current tree, no reset (a merge).
      mergeStartupIntoRunning: function () {
        if (!device.startupText) return { errors: [] };
        var result = configLoader.replay(device, device.startupText, registry);
        prevDerived = derive.deriveDevice(device);
        return result;
      },
      // "reload": a fresh default tree, then replay startupText onto it (silent) if present.
      reload: function () {
        device.running = modelConfig.createDefaultTree(device.profile);
        if (device.startupText) configLoader.replay(device, device.startupText, registry);
        prevDerived = derive.deriveDevice(device);
      }
    };

    function configChanged(dev, kind, log) {
      var next = derive.deriveDevice(device);
      events.diffDevice(prevDerived, next, order).forEach(function (e) {
        if (e.delayMs === 0) log(e.text);
      });
      prevDerived = next;
    }

    return { lab: lab, hooks: { configChanged: configChanged } };
  }

  return { create: create };
});
