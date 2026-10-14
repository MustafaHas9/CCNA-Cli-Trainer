// src/model/lab.js — builds a lab container (devices + links + layout) from a preset. [P1-08]
CT.define('model/lab', ['model/device'], function (device) {
  'use strict';

  function roleToId(preset, role) {
    var found = null;
    preset.devices.forEach(function (d) { if (d.role === role) found = d.id; });
    return found;
  }

  function createFromPreset(preset, profiles) {
    var devices = {};
    var layout = {};
    preset.devices.forEach(function (d) {
      var profile = profiles[d.model];
      devices[d.id] = device.create(profile, d.id, d.role);
      layout[d.id] = { x: d.x || 0, y: d.y || 0 };
    });
    var links = (preset.links || []).map(function (l) {
      return {
        id: l.id,
        a: { device: roleToId(preset, l.a[0]), port: l.a[1] },
        b: { device: roleToId(preset, l.b[0]), port: l.b[1] }
      };
    });
    return {
      id: 'sandbox',
      presetId: preset.id,
      version: 0,
      devices: devices,
      links: links,
      layout: layout,
      nextIds: { device: preset.devices.length + 1, link: links.length + 1 }
    };
  }

  function deviceByRole(lab, role) {
    var ids = Object.keys(lab.devices);
    for (var i = 0; i < ids.length; i++) {
      if (lab.devices[ids[i]].role === role) return lab.devices[ids[i]];
    }
    return null;
  }

  return { createFromPreset: createFromPreset, deviceByRole: deviceByRole };
});
