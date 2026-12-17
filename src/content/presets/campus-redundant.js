// src/content/presets/campus-redundant.js — the campus lab with a second switch-to-switch cable, for spanning tree. SW2 — SW1 — R1 — R2. [P4-06]
CT.define('content/presets/campus-redundant', [], function () {
  'use strict';

  return {
    id: 'campus-redundant',
    name: 'Redundant SW2 — SW1 — R1 — R2',
    devices: [
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 500, y: 180 },
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 300, y: 180 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 700, y: 180, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } },
      { role: 'SW2', id: 'dev-sw2', model: 'cisco-2960', x: 100, y: 180,
        identity: { macSeed: '00d0.ba41', baseMac: '00d0.ba41.2c00', baseMacColon: '00:D0:BA:41:2C:00', serial: 'FOC1010B2S2' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] },
      { id: 'link-2', a: ['R1', 'GigabitEthernet0/1'], b: ['R2', 'GigabitEthernet0/0'] },
      { id: 'link-3', a: ['SW1', 'GigabitEthernet0/1'], b: ['SW2', 'GigabitEthernet0/1'] },
      { id: 'link-4', a: ['SW1', 'GigabitEthernet0/2'], b: ['SW2', 'GigabitEthernet0/2'] }
    ]
  };
});
