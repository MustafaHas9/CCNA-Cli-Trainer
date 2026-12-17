// src/content/presets/ospf-lan.js — three routers on one switch, for DR/BDR election practice. [P4-08]
CT.define('content/presets/ospf-lan', [], function () {
  'use strict';

  return {
    id: 'ospf-lan',
    name: 'R1, R2, R3 on one switch',
    devices: [
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 450, y: 300 },
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 250, y: 130 },
      { role: 'R2', id: 'dev-r2', model: 'cisco-2911', x: 450, y: 130, identity: { macSeed: '0002.1698', serial: 'FTX1524B2R2' } },
      { role: 'R3', id: 'dev-r3', model: 'cisco-2911', x: 650, y: 130, identity: { macSeed: '0003.4a11', serial: 'FTX1524B3R3' } }
    ],
    links: [
      { id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] },
      { id: 'link-2', a: ['R2', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/2'] },
      { id: 'link-3', a: ['R3', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/3'] }
    ]
  };
});
