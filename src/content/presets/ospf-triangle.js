// src/content/presets/ospf-triangle.js — three routers cabled in a triangle, for OSPF path and cost practice. [P4-08]
CT.define('content/presets/ospf-triangle', [], function () {
  'use strict';

  return {
    id: 'ospf-triangle',
    name: 'R1, R2, R3 in a triangle',
    devices: [
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 300, y: 130 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 600, y: 130, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } },
      { role: 'R3', id: 'dev-r3', model: 'cisco-2911', x: 450, y: 300, identity: { macSeed: '0003.4a11', serial: 'FTX1524B3R3' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/1'], b: ['R2', 'GigabitEthernet0/0'] },
      { id: 'link-2', a: ['R1', 'GigabitEthernet0/2'], b: ['R3', 'GigabitEthernet0/0'] },
      { id: 'link-3', a: ['R2', 'GigabitEthernet0/1'], b: ['R3', 'GigabitEthernet0/1'] }
    ]
  };
});
