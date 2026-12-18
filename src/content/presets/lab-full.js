// src/content/presets/lab-full.js — the sandbox lab: every device, with a redundant switch link and a router triangle. [P4-08]
CT.define('content/presets/lab-full', [], function () {
  'use strict';

  return {
    id: 'lab-full',
    name: 'Full lab',
    devices: [
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 500, y: 180 },
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-3560', x: 300, y: 180 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 700, y: 180, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } },
      { role: 'R3', id: 'dev-r3', model: 'cisco-2911', x: 600, y: 330, identity: { macSeed: '0003.4a11', serial: 'FTX1524B3R3' } },
      { role: 'SW2', id: 'dev-sw2', model: 'cisco-2960', x: 100, y: 180,
        identity: { macSeed: '00d0.ba41', baseMac: '00d0.ba41.2c00', baseMacColon: '00:D0:BA:41:2C:00', serial: 'FOC1010B2S2' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] },
      { id: 'link-2', a: ['R1', 'GigabitEthernet0/1'], b: ['R2', 'GigabitEthernet0/0'] },
      { id: 'link-3', a: ['SW1', 'GigabitEthernet0/1'], b: ['SW2', 'GigabitEthernet0/1'] },
      { id: 'link-4', a: ['SW1', 'GigabitEthernet0/2'], b: ['SW2', 'GigabitEthernet0/2'] },
      { id: 'link-5', a: ['R1', 'GigabitEthernet0/2'], b: ['R3', 'GigabitEthernet0/0'] },
      { id: 'link-6', a: ['R2', 'GigabitEthernet0/1'], b: ['R3', 'GigabitEthernet0/1'] }
    ]
  };
});
