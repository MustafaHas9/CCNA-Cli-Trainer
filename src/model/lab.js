// src/model/lab.js — builds a lab container (devices + links + layout) from a preset, and (de)serializes it. [P1-08, P2-02]
CT.define('model/lab', ['model/device', 'model/topology'], function (device, topology) {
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
      // A preset may give a second device of a model its own MAC addresses and serial number.
      if (d.identity) profile = Object.assign({}, profile, d.identity);
      devices[d.id] = device.create(profile, d.id, d.role);
      layout[d.id] = { x: d.x || 0, y: d.y || 0 };
    });
    var lab = {
      id: 'sandbox',
      presetId: preset.id,
      version: 0,
      devices: devices,
      links: [],
      layout: layout,
      nextIds: { device: preset.devices.length + 1, link: 1 }
    };
    (preset.links || []).forEach(function (l) {
      var added = topology.addLink(lab, { device: roleToId(preset, l.a[0]), port: l.a[1] }, { device: roleToId(preset, l.b[0]), port: l.b[1] }, l.cable);
      if (!added.ok) throw new Error('preset "' + preset.id + '": ' + added.error);
    });
    lab.version = 0;
    return lab;
  }

  function deviceByRole(lab, role) {
    var ids = Object.keys(lab.devices);
    for (var i = 0; i < ids.length; i++) {
      if (lab.devices[ids[i]].role === role) return lab.devices[ids[i]];
    }
    return null;
  }

  // LabSave (ARCH §7.2). Running config is IOS text produced by the engine, so the caller supplies it:
  // runningTextOf(device) -> string.
  function serialize(lab, runningTextOf) {
    return {
      presetId: lab.presetId,
      devices: Object.keys(lab.devices).map(function (id) {
        var d = lab.devices[id];
        return { id: d.id, role: d.role, model: d.model, runningText: runningTextOf(d), startupText: d.startupText, flash: d.flash };
      }),
      links: lab.links.map(function (l) { return { id: l.id, a: { device: l.a.device, port: l.a.port }, b: { device: l.b.device, port: l.b.port }, cable: l.cable }; }),
      layout: JSON.parse(JSON.stringify(lab.layout)),
      nextIds: { device: lab.nextIds.device, link: lab.nextIds.link }
    };
  }

  // -> { lab, runningTexts: { deviceId: text } }. Devices come back at factory defaults with their startup
  // config restored; the caller replays runningTexts through the engine (model cannot).
  function deserialize(save, profiles) {
    var lab = {
      id: 'sandbox', presetId: save.presetId, version: 0, devices: {}, links: [],
      layout: JSON.parse(JSON.stringify(save.layout)),
      nextIds: { device: save.nextIds.device, link: save.nextIds.link }
    };
    var runningTexts = {};
    save.devices.forEach(function (d) {
      var dev = device.create(profiles[d.model], d.id, d.role);
      dev.startupText = d.startupText;
      dev.flash = d.flash || {};
      lab.devices[d.id] = dev;
      runningTexts[d.id] = d.runningText;
    });
    save.links.forEach(function (l) {
      lab.links.push({ id: l.id, a: { device: l.a.device, port: l.a.port }, b: { device: l.b.device, port: l.b.port }, cable: l.cable });
    });
    return { lab: lab, runningTexts: runningTexts };
  }

  return { createFromPreset: createFromPreset, deviceByRole: deviceByRole, serialize: serialize, deserialize: deserialize };
});
