// src/content/presets/l3-channel.js — two multilayer switches joined by two cables, for routed EtherChannel practice. [P4-24]
CT.define('content/presets/l3-channel', [], function () {
  'use strict';
  return {
    id: 'l3-channel',
    name: 'SW1 and SW2 (3560) with two links',
    devices: [
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-3560', x: 200, y: 200 },
      { role: 'SW2', id: 'dev-sw2', model: 'cisco-3560', x: 520, y: 200, identity: { macSeed: '0060.3e5a', baseMac: '0060.3e5a.7100', baseMacColon: '00:60:3E:5A:71:00', serial: 'FOC1524B2SW' } }
    ],
    links: [
      { id: 'link-1', a: ['SW1', 'GigabitEthernet0/1'], b: ['SW2', 'GigabitEthernet0/1'] },
      { id: 'link-2', a: ['SW1', 'GigabitEthernet0/2'], b: ['SW2', 'GigabitEthernet0/2'] }
    ]
  };
});