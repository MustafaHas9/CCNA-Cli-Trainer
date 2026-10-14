// src/boot/start.js — boots the chosen entry point (app or test runner) once the DOM is ready. [P1-01]
(function () {
  'use strict';

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  onReady(function () {
    var root = document.getElementById('app');
    try {
      var entryId = window.CT_ENTRY || 'app/main';
      var entry = CT.require(entryId);
      entry.start(root);
    } catch (e) {
      if (root) {
        root.textContent = 'Startup error: ' + (e && e.message ? e.message : String(e));
      }
      if (window.console && window.console.error) window.console.error(e);
    }
  });
})();
