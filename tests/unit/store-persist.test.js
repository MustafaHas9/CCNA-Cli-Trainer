// tests/unit/store-persist.test.js — persist: round-trip, quarantine, memory mode, quota, migrations, autosave (P1-15). [P1-15]
CT.define('tests/unit/store-persist.test', ['store/persist', 'store/storage', 'store/schema', 'store/migrations/001-initial', 'store/migrations/002-multi-device'], function (persist, storage, schema, mig001, mig002) {
  'use strict';

  function fakeBackend(opts) {
    opts = opts || {};
    var map = {};
    return {
      map: map,
      get length() { return Object.keys(map).length; },
      key: function (i) { return Object.keys(map)[i]; },
      getItem: function (k) { return k in map ? map[k] : null; },
      setItem: function (k, v) {
        if (opts.maxLen && String(v).length > opts.maxLen) { var e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
        map[k] = String(v);
      },
      removeItem: function (k) { delete map[k]; }
    };
  }

  function rig(backend, extra) {
    var clock = { t: 1760000000000 };
    var pending = [];
    var opts = {
      storage: storage.create(backend), now: function () { return clock.t; }, appVersion: '0.1.0-dev',
      timers: { set: function (fn) { pending.push(fn); return pending.length; }, clear: function (id) { pending[id - 1] = null; } }
    };
    Object.keys(extra || {}).forEach(function (k) { opts[k] = extra[k]; });
    var p = persist.create(opts);
    return { p: p, clock: clock, fire: function () { var fns = pending.filter(Boolean); pending.length = 0; fns.forEach(function (f) { f(); }); } };
  }

  function attempts(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push({ attemptId: 'a' + i, challengeId: 'c', startedAt: i, pad: 'xxxxxxxxxxxxxxxxxxxx' });
    return out;
  }

  function withSetting(p, key, value) {
    var s = Object.assign({}, p.get('settings'));
    s[key] = value;
    p.set('settings', s);
  }

  return {
    suite: 'store-persist',
    env: 'any',
    cases: [
      { name: 'save then load round-trips every key through a new instance', run: function (t) {
        var b = fakeBackend();
        var a = rig(b);
        a.p.load();
        a.p.set('labSandbox', { presetId: 'r1-only', devices: [{ id: 'd', runningText: 'hostname Lab' }] });
        withSetting(a.p, 'fontSize', 18);
        a.p.flush();
        var c = rig(b);
        var res = c.p.load();
        t.deepEqual(res.events, []);
        t.equal(c.p.get('labSandbox').devices[0].runningText, 'hostname Lab');
        t.equal(c.p.get('settings').fontSize, 18);
        t.equal(c.p.get('meta').schemaVersion, schema.CURRENT_SCHEMA_VERSION);
      } },

      { name: 'a checksum mismatch quarantines the key, restores defaults and reports a banner event', run: function (t) {
        var b = fakeBackend();
        var a = rig(b);
        a.p.load();
        withSetting(a.p, 'fontSize', 22);
        a.p.flush();
        var env = JSON.parse(b.map[schema.KEYS.settings]);
        env.data.fontSize = 99;
        b.map[schema.KEYS.settings] = JSON.stringify(env);

        var c = rig(b);
        var res = c.p.load();
        t.equal(res.events.filter(function (e) { return e.type === 'quarantine'; }).length, 1);
        t.equal(c.p.get('settings').fontSize, 14);
        t.ok(Object.keys(b.map).some(function (k) { return k.indexOf('ccnaTrainer:quarantine:settings:') === 0; }), 'raw value kept aside');
        t.ok(!(schema.KEYS.settings in b.map), 'the damaged key is removed');
      } },

      { name: 'storage that throws on access gives memory mode and still holds data', run: function (t) {
        var bad = fakeBackend();
        bad.setItem = function () { throw new Error('denied'); };
        var a = rig(bad);
        var res = a.p.load();
        t.equal(res.mode, 'memory');
        t.ok(res.events.some(function (e) { return e.type === 'memory-mode'; }));
        a.p.set('labSandbox', { x: 1 });
        t.equal(a.p.get('labSandbox').x, 1);
        t.equal(a.p.backupStatus().level, 'error');
      } },

      { name: 'quota exceeded prunes history to the newest 200 and retries', run: function (t) {
        var b = fakeBackend({ maxLen: 20000 });
        var a = rig(b);
        a.p.load();
        a.p.set('history', { attempts: attempts(300) });
        var events = [];
        a.p.on(function (e) { events.push(e.type); });
        a.p.flush();
        t.equal(a.p.get('history').attempts.length, 200);
        t.equal(a.p.get('history').attempts[0].attemptId, 'a100');
        t.ok(events.indexOf('quota-exceeded') === -1, 'no banner when the retry works');
        t.equal(schema.unwrap(b.map[schema.KEYS.history]).data.attempts.length, 200);
      } },

      { name: 'quota still exceeded after pruning raises a quota-exceeded event once', run: function (t) {
        var b = fakeBackend({ maxLen: 50 });
        var a = rig(b);
        a.p.load();
        var events = [];
        a.p.on(function (e) { events.push(e.type); });
        a.p.set('labSandbox', { big: attempts(5) });
        a.p.flush();
        a.p.set('labSandbox', { big: attempts(6) });
        a.p.flush();
        t.equal(events.filter(function (e) { return e === 'quota-exceeded'; }).length, 1);
        t.equal(a.p.get('labSandbox').big.length, 6, 'the app keeps running in memory');
      } },

      { name: 'a v1 fixture is upgraded through the real migrations and a later fake one', run: function (t) {
        var b = fakeBackend();
        var a = rig(b, { currentVersion: 1, migrations: [mig001] });
        a.p.load();
        withSetting(a.p, 'fontSize', 20);
        a.p.flush();
        t.equal(schema.unwrap(b.map[schema.KEYS.meta]).data.schemaVersion, 1, 'the fixture really is version 1');

        var m003 = { from: 2, to: 3, migrate: function (all) { all.settings.tabWidth = 8; all.progress.upgraded = true; return all; } };
        var c = rig(b, { migrations: [mig001, mig002, m003], currentVersion: 3 });
        var res = c.p.load();
        t.ok(res.events.some(function (e) { return e.type === 'migrated' && e.from === 1 && e.to === 3; }));
        t.equal(c.p.get('settings').tabWidth, 8);
        t.equal(c.p.get('settings').fontSize, 20, 'existing values survive');
        t.equal(c.p.get('meta').schemaVersion, 3);
        c.p.flush();
        t.equal(schema.unwrap(b.map[schema.KEYS.meta]).data.schemaVersion, 3);
      } },

      { name: 'data from a newer schema is refused, never overwritten', run: function (t) {
        var b = fakeBackend();
        var meta = schema.defaultFor('meta', 1, 'zz');
        meta.schemaVersion = 7;
        b.map[schema.KEYS.meta] = schema.wrap(meta);
        var before = b.map[schema.KEYS.meta];
        var a = rig(b);
        var res = a.p.load();
        t.equal(res.refused, true);
        t.equal(res.mode, 'refused');
        t.equal(res.events[0].message, 'Data is from a newer version — export it from that version');
        withSetting(a.p, 'fontSize', 30);
        a.p.flush();
        t.equal(b.map[schema.KEYS.meta], before);
        t.ok(!(schema.KEYS.settings in b.map));
      } },

      { name: 'autosave is debounced: nothing is written until the timer fires, and unchanged keys are skipped', run: function (t) {
        var b = fakeBackend();
        var a = rig(b);
        a.p.load();
        a.p.set('labSandbox', { n: 1 });
        t.ok(!(schema.KEYS.labSandbox in b.map), 'not written yet');
        a.fire();
        t.ok(schema.KEYS.labSandbox in b.map, 'written after the debounce');
        var first = b.map[schema.KEYS.labSandbox];
        b.setItem = function () { throw new Error('should not write again'); };
        a.p.set('labSandbox', { n: 1 });
        a.fire();
        t.equal(b.map[schema.KEYS.labSandbox], first);
      } },

      { name: 'backup status: never, N days, and amber when backupReminderDays is 0', run: function (t) {
        var a = rig(fakeBackend());
        a.p.load();
        t.equal(a.p.backupStatus().text, 'Backup · never');
        t.equal(a.p.backupStatus().level, 'ok');
        a.p.recordBackup();
        a.clock.t += 3 * 86400000;
        t.equal(a.p.backupStatus().text, 'Backup · 3d');
        t.equal(a.p.backupStatus().level, 'ok');
        withSetting(a.p, 'backupReminderDays', 0);
        t.equal(a.p.backupStatus().level, 'warn');
      } },

      { name: '25 changes since the last backup turns the indicator amber', run: function (t) {
        var a = rig(fakeBackend());
        a.p.load();
        a.p.recordBackup();
        for (var i = 0; i < 25; i++) a.p.set('labSandbox', { n: i });
        t.equal(a.p.backupStatus().level, 'warn');
      } },

      { name: 'pre-import snapshot gives a one-level undo', run: function (t) {
        var a = rig(fakeBackend());
        a.p.load();
        a.p.set('labSandbox', { host: 'before' });
        a.p.savePreImport();
        a.p.set('labSandbox', { host: 'after' });
        t.equal(a.p.undoImport(), true);
        t.equal(a.p.get('labSandbox').host, 'before');
      } }
    ]
  };
});
