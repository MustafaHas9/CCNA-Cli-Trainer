// src/content/presets/r1-only.js — Phase 1 preset: a single 2911 router, no links. [P1-08]
CT.define('content/presets/r1-only', [], function () {
  'use strict';
  return {
    id: 'r1-only',
    name: 'R1 (single router)',
    devices: [{ role: 'R1', id: 'dev-r1', model: 'cisco-2911', x: 220, y: 180 }],
    links: []
  };
});
