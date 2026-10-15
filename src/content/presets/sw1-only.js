// src/content/presets/sw1-only.js — Phase 2 preset: a single 2960 switch, no links. [P2-01]
CT.define('content/presets/sw1-only', [], function () {
  'use strict';
  return {
    id: 'sw1-only',
    name: 'SW1 (single switch)',
    devices: [{ role: 'SW1', id: 'dev-sw1', model: 'cisco-2960', x: 220, y: 180 }],
    links: []
  };
});
