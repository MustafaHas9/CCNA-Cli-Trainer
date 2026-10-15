// src/content/presets/r1-sw1.js — Phase 2 preset: R1 (2911) cabled to SW1 (2960). [P2-02]
CT.define('content/presets/r1-sw1', [], function () {
  'use strict';
  return {
    id: 'r1-sw1',
    name: 'R1 — SW1',
    devices: [
      { role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 220, y: 180 },
      { role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 520, y: 180 }
    ],
    links: [{ id: 'link-1', a: ['R1', 'GigabitEthernet0/0'], b: ['SW1', 'FastEthernet0/1'] }]
  };
});
