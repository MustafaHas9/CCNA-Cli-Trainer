// src/model/device.js — creates a live device instance (running config + runtime state) from a profile. [P1-04]
CT.define('model/device', ['model/config'], function (config) {
  'use strict';

  function create(profile, id, role) {
    return {
      id: id,
      role: role,
      model: profile.model,
      profile: profile,
      running: config.createDefaultTree(profile),
      startupText: null,
      flash: {},
      runtime: {
        bootedAt: 0,
        state: 'running',
        arp: [],
        macTable: [],
        counters: {},
        commandLog: []
      }
    };
  }

  function listInterfaces(device) {
    return config.listInterfaceNames(device.profile);
  }

  function resetRunningToDefaults(device) {
    device.running = config.createDefaultTree(device.profile);
  }

  return { create: create, listInterfaces: listInterfaces, resetRunningToDefaults: resetRunningToDefaults };
});
