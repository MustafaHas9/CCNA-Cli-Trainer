// src/content/presets/vtp-chain.js — three switches in a line for VTP practice: SW1 — SW2 — SW3. [P4-18]
CT.define('content/presets/vtp-chain', [], function () {
  'use strict';
  return {
    id: 'vtp-chain',
    name: 'SW1 — SW2 — SW3',
    devices: [
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 150, y: 180 },
      { role: 'SW2', id: 'dev-sw2', model: 'cisco-2960', x: 400, y: 180, identity: { macSeed: '00d0.ba41', baseMac: '00d0.ba41.2c00', baseMacColon: '00:D0:BA:41:2C:00', serial: 'FOC1010B2S2' } },
      { role: 'SW3', id: 'dev-sw3', model: 'cisco-2960', x: 650, y: 180, identity: { macSeed: '0060.3e5a', baseMac: '0060.3e5a.7100', baseMacColon: '00:60:3E:5A:71:00', serial: 'FOC1011C3S3' } }
    ],
    links: [
      { id: 'link-1', a: ['SW1', 'GigabitEthernet0/1'], b: ['SW2', 'GigabitEthernet0/1'] },
      { id: 'link-2', a: ['SW2', 'GigabitEthernet0/2'], b: ['SW3', 'GigabitEthernet0/1'] }
    ]
  };
});