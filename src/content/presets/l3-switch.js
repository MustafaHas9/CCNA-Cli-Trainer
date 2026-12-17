// src/content/presets/l3-switch.js — a multilayer switch with three routers acting as hosts and gateways. [P4-19]
CT.define('content/presets/l3-switch', [], function () {
  'use strict';
  return {
    id: 'l3-switch',
    name: 'SW1 (3560) with R1, R2, R3',
    devices: [
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-3560', x: 400, y: 250 },
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 150, y: 80 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 400, y: 80, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } },
      { role: 'R3', id: 'dev-r3', model: 'cisco-2911', x: 650, y: 80, identity: { macSeed: '0003.4a11', serial: 'FTX1524B3R3' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] },
      { id: 'link-2', a: ['R2', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/2'] },
      { id: 'link-3', a: ['R3', 'GigabitEthernet0/0'], b: ['SW1', 'GigabitEthernet0/1'] }
    ]
  };
});