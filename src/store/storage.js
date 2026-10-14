// src/store/storage.js — the only module that touches the browser's key/value store; falls back to memory. [P1-15]
CT.define('store/storage', [], function () {
  'use strict';

  function isQuotaError(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      e.code === 22 || e.code === 1014);
  }

  function defaultBackend() {
    try { return typeof window !== 'undefined' ? window.localStorage || null : null; } catch (e) { return null; }
  }

  // backend: an object with getItem/setItem/removeItem/key/length (tests pass a fake). Omit it for the real one.
  // Any throw while probing it, or later, drops us to memory-only mode (ARCH §7.3).
  function create(backend) {
    if (backend === undefined) backend = defaultBackend();
    var mem = {};
    var mode = 'local';

    function degrade() { backend = null; mode = 'memory'; }

    if (backend) {
      try {
        backend.setItem('ccnaTrainer:probe', '1');
        backend.removeItem('ccnaTrainer:probe');
      } catch (e) { degrade(); }
    } else {
      degrade();
    }

    function get(key) {
      if (backend) {
        try { var v = backend.getItem(key); return v === undefined ? null : v; } catch (e) { degrade(); }
      }
      return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
    }

    // -> { ok:true } | { ok:false, quota:boolean, error }
    function set(key, text) {
      if (backend) {
        try { backend.setItem(key, text); return { ok: true }; } catch (e) {
          if (isQuotaError(e)) return { ok: false, quota: true, error: e };
          degrade();
        }
      }
      mem[key] = text;
      return { ok: true };
    }

    function remove(key) {
      if (backend) {
        try { backend.removeItem(key); return; } catch (e) { degrade(); }
      }
      delete mem[key];
    }

    function keys() {
      var out = [];
      if (backend) {
        try {
          for (var i = 0; i < backend.length; i++) out.push(backend.key(i));
          return out;
        } catch (e) { degrade(); }
      }
      return Object.keys(mem);
    }

    return { mode: function () { return mode; }, get: get, set: set, remove: remove, keys: keys };
  }

  return { create: create };
});
