// src/store/schema.js — storage keys, defaults, and the checksummed value envelope (ARCH §7.2). [P1-15]
CT.define('store/schema', ['util/hash'], function (hash) {
  'use strict';

  var CURRENT_SCHEMA_VERSION = 2;
  var PREFIX = 'ccnaTrainer:';

  // short name -> storage key
  var KEYS = {
    meta: PREFIX + 'meta',
    settings: PREFIX + 'settings',
    labSandbox: PREFIX + 'lab:sandbox',
    progress: PREFIX + 'progress',
    history: PREFIX + 'history'
  };
  var PRE_IMPORT_KEY = PREFIX + 'preImport';
  var NAMES = Object.keys(KEYS);

  var HISTORY_MAX = 500;
  var HISTORY_PRUNED = 200;

  function defaultSettings() {
    // realisticDelays stays false: P1-14 shipped the sandbox with it off.
    return {
      courseDay: 99, realisticDelays: false, honorExecTimeout: true, confirmBeforeClose: true,
      theme: 'system', fontSize: 14, backupReminderDays: 7, terminalLength: 24, historySize: 10,
      terminalTheme: 'light', terminalFontSize: 'auto', canvasBackground: 'white', iconColor: 'blue',
      showPortLabels: true, showLinkLights: true, varyLabs: true
    };
  }

  function defaultMeta(now, installId) {
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION, appVersion: '', installId: installId,
      createdAt: now, lastSavedAt: null, lastBackupAt: null, changesSinceBackup: 0
    };
  }

  function defaultFor(name, now, installId) {
    if (name === 'meta') return defaultMeta(now, installId);
    if (name === 'settings') return defaultSettings();
    if (name === 'progress') return { challenges: {} };
    if (name === 'history') return { attempts: [] };
    return null;
  }

  function checksum(data) {
    var hex = hash.fnv1a32(JSON.stringify(data)).toString(16);
    while (hex.length < 8) hex = '0' + hex;
    return hex;
  }

  function wrap(data) {
    return JSON.stringify({ v: CURRENT_SCHEMA_VERSION, sum: checksum(data), data: data });
  }

  // -> { ok:true, data } | { ok:false, reason:'parse'|'shape'|'checksum' }
  function unwrap(text) {
    var env;
    try { env = JSON.parse(text); } catch (e) { return { ok: false, reason: 'parse' }; }
    if (!env || typeof env !== 'object' || typeof env.sum !== 'string' || !('data' in env)) {
      return { ok: false, reason: 'shape' };
    }
    if (checksum(env.data) !== env.sum) return { ok: false, reason: 'checksum' };
    return { ok: true, data: env.data };
  }

  return {
    CURRENT_SCHEMA_VERSION: CURRENT_SCHEMA_VERSION, PREFIX: PREFIX, KEYS: KEYS, NAMES: NAMES,
    PRE_IMPORT_KEY: PRE_IMPORT_KEY, HISTORY_MAX: HISTORY_MAX, HISTORY_PRUNED: HISTORY_PRUNED,
    defaultSettings: defaultSettings, defaultFor: defaultFor, checksum: checksum, wrap: wrap, unwrap: unwrap
  };
});
