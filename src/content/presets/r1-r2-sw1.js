// src/content/presets/r1-r2-sw1.js — Phase 4 preset for routing: SW1 — R1 — R2. [P4-01]
CT.define('content/presets/r1-r2-sw1', [], function () {
  'use strict';

  return {
    id: 'r1-r2-sw1',
    name: 'SW1 — R1 — R2',
    devices: [
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 360, y: 180 },
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 100, y: 180 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 620, y: 180, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] },
      { id: 'link-2', a: ['R1', 'GigabitEthernet0/1'], b: ['R2', 'GigabitEthernet0/0'] }
    ]
  };
});
