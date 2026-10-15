// src/challenge/instantiate.js — builds the fresh lab a challenge starts from (ARCH §8.2). [P3-01]
CT.define('challenge/instantiate', ['model/lab', 'engine/config-loader', 'engine/running-config'], function (labLib, configLoader, runningConfig) {
  'use strict';

  function specsList(registry) {
    return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; });
  }

  // env: { presets, profiles, registry }. -> { lab, deviceId(role) }. A setup line that fails throws an Error naming
  // the role and line number, so a broken challenge cannot start half-built.
  function instantiate(challenge, env) {
    var preset = env.presets[challenge.lab.preset];
    var lab = labLib.createFromPreset(preset, env.profiles);

    Object.keys(challenge.lab.devices || {}).forEach(function (role) {
      var entry = challenge.lab.devices[role];
      var device = labLib.deviceByRole(lab, role);
      var result = configLoader.replay(device, entry.config.join('\n'), env.registry, { strict: true });
      if (result.errors.length) {
        var first = result.errors[0];
        var e = new Error('Setup for ' + role + ' failed at line ' + first.lineNo + ' ("' + first.text + '"): ' + first.message);
        e.role = role;
        e.lineNo = first.lineNo;
        throw e;
      }
      if (entry.saveStartup) {
        device.startupText = runningConfig.renderBody(device.profile, device.running, specsList(env.registry)).join('\n');
      }
    });

    Object.keys(lab.devices).forEach(function (id) { lab.devices[id].runtime.commandLog = []; });

    return {
      lab: lab,
      deviceId: function (role) { return labLib.deviceByRole(lab, role).id; }
    };
  }

  return { instantiate: instantiate };
});
