// src/store/migrations/002-multi-device.js — upgrades a single-router sandbox save to the R1 + SW1 lab. [P2-10]
CT.define('store/migrations/002-multi-device', [], function () {
  'use strict';

  return {
    from: 1,
    to: 2,
    migrate: function (all) {
      var save = all.labSandbox;
      if (!save || save.presetId !== 'r1-only') return all;

      var devices = save.devices.slice();
      // SW1 starts from its factory defaults: no saved text, so the app leaves it as built.
      devices.push({ id: 'dev-sw1', role: 'SW1', model: 'cisco-2960', runningText: null, startupText: null, flash: {} });

      var layout = Object.assign({}, save.layout);
      layout['dev-sw1'] = { x: 520, y: 180 };

      all.labSandbox = Object.assign({}, save, {
        presetId: 'r1-sw1',
        devices: devices,
        links: [{ id: 'link-1', a: { device: 'dev-r1', port: 'GigabitEthernet0/0' }, b: { device: 'dev-sw1', port: 'FastEthernet0/1' }, cable: 'copper-straight' }],
        layout: layout,
        nextIds: { device: 3, link: 2 }
      });
      return all;
    }
  };
});
