// src/app/state.js — in-memory UI state for the single-router sandbox, seeded from saved settings. [P1-14, P1-15]
CT.define('app/state', ['store/schema'], function (schema) {
  'use strict';

  // saved: the settings object persist.load() returned (already defaulted); omit for a bare default state.
  function create(saved) {
    return { settings: Object.assign(schema.defaultSettings(), saved || {}) };
  }

  return { create: create };
});
