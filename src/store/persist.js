// src/store/persist.js — load/migrate/autosave/quarantine/quota handling over store/storage (ARCH §7.3). [P1-15]
CT.define('store/persist', ['store/schema', 'store/migrations/001-initial', 'store/migrations/002-multi-device', 'util/hash'], function (schema, mig001, mig002, hash) {
  'use strict';

  var DAY_MS = 86400000;
  var NEWER_VERSION_TEXT = 'Data is from a newer version — export it from that version';

  // opts: storage (required), appVersion, now(), timers {set, clear}, migrations[], currentVersion, debounceMs.
  function create(opts) {
    var storage = opts.storage;
    var now = opts.now || function () { return Date.now(); };
    var timers = opts.timers || {
      set: function (fn, ms) { return setTimeout(fn, ms); },
      clear: function (id) { clearTimeout(id); }
    };
    var migrations = opts.migrations || [mig001, mig002];
    var currentVersion = opts.currentVersion || schema.CURRENT_SCHEMA_VERSION;
    var debounceMs = opts.debounceMs === undefined ? 500 : opts.debounceMs;

    var data = {};
    var written = {};   // name -> last text actually stored (a write is skipped when nothing changed)
    var dirty = {};
    var listeners = [];
    var timer = null;
    var refused = false;
    var quotaWarned = false;

    function emit(ev) { listeners.forEach(function (fn) { fn(ev); }); }

    function quarantine(name, text) {
      storage.set(schema.PREFIX + 'quarantine:' + name + ':' + now(), text);
      storage.remove(schema.KEYS[name]);
    }

    function applyMigrations(all, version, events) {
      var from = version;
      while (version < currentVersion) {
        var step = null;
        migrations.forEach(function (m) { if (m.from === version) step = m; });
        if (!step) return { ok: false, version: version };
        all = step.migrate(all);
        version = step.to;
      }
      events.push({ type: 'migrated', from: from, to: version });
      return { ok: true, version: version, all: all };
    }

    function load() {
      var events = [];
      var raw = {};
      var present = 0;
      schema.NAMES.forEach(function (name) {
        var text = storage.get(schema.KEYS[name]);
        if (text === null) return;
        present++;
        var r = schema.unwrap(text);
        if (!r.ok) {
          quarantine(name, text);
          events.push({ type: 'quarantine', key: schema.KEYS[name], reason: r.reason });
          return;
        }
        raw[name] = r.data;
        written[name] = text;
      });

      var version = currentVersion;
      if (raw.meta && typeof raw.meta.schemaVersion === 'number') version = raw.meta.schemaVersion;
      else if (present === 0) version = currentVersion;

      var installId = raw.meta && raw.meta.installId ||
        (opts.makeId ? opts.makeId() : hash.fnv1a32(String(now()) + ':install').toString(16));

      if (version > currentVersion) {
        refused = true;
        events.push({ type: 'newer-version', message: NEWER_VERSION_TEXT });
        raw = {};
        version = currentVersion;
      } else if (version < currentVersion) {
        var res = applyMigrations(raw, version, events);
        if (res.ok) {
          raw = res.all;
          schema.NAMES.forEach(function (n) { if (raw[n] !== undefined) dirty[n] = true; });
        } else {
          refused = true;
          events.push({ type: 'newer-version', message: NEWER_VERSION_TEXT });
          raw = {};
        }
      }

      schema.NAMES.forEach(function (name) {
        if (raw[name] !== undefined) { data[name] = raw[name]; return; }
        data[name] = schema.defaultFor(name, now(), installId);
        if (name !== 'labSandbox') dirty[name] = true;
      });
      data.settings = Object.assign(schema.defaultSettings(), data.settings);
      data.meta.schemaVersion = currentVersion;
      if (opts.appVersion && data.meta.appVersion !== opts.appVersion) {
        data.meta.appVersion = opts.appVersion;
        dirty.meta = true;
      }
      if (refused) dirty = {};

      if (storage.mode() === 'memory') events.push({ type: 'memory-mode' });
      return { events: events, mode: refused ? 'refused' : storage.mode(), refused: refused };
    }

    function pruneHistory() {
      var attempts = data.history.attempts;
      if (attempts.length <= schema.HISTORY_PRUNED) return false;
      data.history.attempts = attempts.slice(attempts.length - schema.HISTORY_PRUNED);
      dirty.history = true;
      return true;
    }

    function writeKey(name, retried) {
      var text = schema.wrap(data[name]);
      if (text === written[name]) { delete dirty[name]; return true; }
      var res = storage.set(schema.KEYS[name], text);
      if (res.ok) { written[name] = text; delete dirty[name]; return true; }
      if (res.quota && !retried && pruneHistory()) {
        if (name !== 'history') writeKey('history', true);
        return writeKey(name, true);
      }
      if (!quotaWarned) { quotaWarned = true; emit({ type: 'quota-exceeded' }); }
      return false;
    }

    function flush() {
      if (timer !== null) { timers.clear(timer); timer = null; }
      if (refused) return false;
      var wrote = false;
      Object.keys(dirty).forEach(function (name) {
        if (name === 'meta') return;
        if (writeKey(name)) wrote = true;
      });
      if (wrote) { data.meta.lastSavedAt = now(); dirty.meta = true; }
      if (dirty.meta) writeKey('meta');
      emit({ type: 'status' });
      return wrote;
    }

    function schedule() {
      if (timer !== null) timers.clear(timer);
      timer = timers.set(function () { timer = null; flush(); }, debounceMs);
    }

    // opts.quiet: saved, but not counted towards the backup reminder.
    function set(name, value, opts) {
      var before = JSON.stringify(data[name]);
      data[name] = value;
      if (refused || before === JSON.stringify(value)) return false;
      dirty[name] = true;
      if (name !== 'meta' && !(opts && opts.quiet)) { data.meta.changesSinceBackup++; dirty.meta = true; }
      schedule();
      return true;
    }

    function backupStatus() {
      var meta = data.meta;
      if (storage.mode() === 'memory') return { level: 'error', text: 'Backup · not saved' };
      var base = meta.lastBackupAt !== null ? meta.lastBackupAt : meta.createdAt;
      var ageDays = Math.max(0, Math.floor((now() - base) / DAY_MS));
      var due = ageDays >= data.settings.backupReminderDays || meta.changesSinceBackup >= 25;
      return {
        level: due ? 'warn' : 'ok',
        text: meta.lastBackupAt !== null ? 'Backup · ' + ageDays + 'd' : 'Backup · never'
      };
    }

    function recordBackup() {
      data.meta.lastBackupAt = now();
      data.meta.changesSinceBackup = 0;
      dirty.meta = true;
      if (!refused) schedule();
      emit({ type: 'status' });
    }

    function snapshot() {
      return JSON.parse(JSON.stringify({
        settings: data.settings, labs: { sandbox: data.labSandbox },
        progress: data.progress, history: data.history
      }));
    }

    function restoreSnapshot(snap) {
      set('settings', Object.assign(schema.defaultSettings(), snap.settings));
      set('labSandbox', snap.labs && snap.labs.sandbox || null);
      set('progress', snap.progress);
      set('history', snap.history);
    }

    function savePreImport() {
      return storage.set(schema.PRE_IMPORT_KEY, schema.wrap(snapshot())).ok;
    }

    function undoImport() {
      var text = storage.get(schema.PRE_IMPORT_KEY);
      var r = text === null ? { ok: false } : schema.unwrap(text);
      if (!r.ok) return false;
      restoreSnapshot(r.data);
      return true;
    }

    return {
      load: load, now: now, get: function (name) { return data[name]; }, set: set, flush: flush,
      on: function (fn) { listeners.push(fn); },
      mode: function () { return refused ? 'refused' : storage.mode(); },
      installId: function () { return data.meta.installId; },
      backupStatus: backupStatus, recordBackup: recordBackup,
      snapshot: snapshot, restoreSnapshot: restoreSnapshot,
      savePreImport: savePreImport, undoImport: undoImport,
      canUndoImport: function () { return storage.get(schema.PRE_IMPORT_KEY) !== null; }
    };
  }

  return { create: create, NEWER_VERSION_TEXT: NEWER_VERSION_TEXT };
});
