// src/store/migrations/001-initial.js — baseline: fills any key missing from pre-versioned data with defaults. [P1-15]
CT.define('store/migrations/001-initial', ['store/schema'], function (schema) {
  'use strict';

  return {
    from: 0,
    to: 1,
    migrate: function (all) {
      var now = all.meta && all.meta.createdAt || 0;
      var installId = all.meta && all.meta.installId || '';
      ['meta', 'settings', 'progress', 'history'].forEach(function (name) {
        if (!all[name]) all[name] = schema.defaultFor(name, now, installId);
      });
      all.settings = Object.assign(schema.defaultSettings(), all.settings);
      return all;
    }
  };
});
