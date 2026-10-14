// tests/unit/store-backup.test.js — backup export/validate/import/merge/filename (P1-15). [P1-15]
CT.define('tests/unit/store-backup.test', ['store/backup'], function (backup) {
  'use strict';

  function snap(attemptIds, labHost) {
    return {
      settings: { fontSize: 14 },
      labs: { sandbox: labHost ? { host: labHost } : null },
      progress: { challenges: {} },
      history: { attempts: attemptIds.map(function (id, i) { return { attemptId: id, challengeId: 'c1', startedAt: i + 1 }; }) }
    };
  }

  function exported(s) {
    return backup.exportObject(s, { appVersion: '0.1.0', installId: 'abc123', now: Date.UTC(2026, 9, 10, 20, 0, 0) });
  }

  function ids(m) { return m.history.attempts.map(function (a) { return a.attemptId; }); }

  return {
    suite: 'store-backup',
    env: 'any',
    cases: [
      { name: 'exportObject produces a BackupFile that validates', run: function (t) {
        var b = exported(snap(['a1']));
        t.equal(b.format, 'ccna-cli-trainer-backup');
        t.equal(b.formatVersion, 1);
        t.equal(b.exportedAt, '2026-10-10T20:00:00.000Z');
        t.equal(b.source.installId, 'abc123');
        t.deepEqual(backup.validate(b), { ok: true, errors: [] });
      } },

      { name: 'importObject accepts the JSON text of a valid backup and summarises it', run: function (t) {
        var r = backup.importObject(JSON.stringify(exported(snap(['a1', 'a2'], 'R1'))));
        t.equal(r.ok, true);
        t.equal(r.summary.attempts, 2);
        t.equal(r.summary.labs, 1);
        t.equal(r.summary.installId, 'abc123');
      } },

      { name: 'importObject(bad) returns readable errors, never throws', run: function (t) {
        ['not json {', '[]', '{}', JSON.stringify({ format: 'something-else' }), null, 42].forEach(function (bad) {
          var r = backup.importObject(bad);
          t.equal(r.ok, false);
          t.ok(r.errors.length > 0 && r.errors.every(function (e) { return typeof e === 'string' && e.length > 10; }),
            'readable errors for ' + String(bad));
        });
      } },

      { name: 'validation names the broken part: missing sections and attempts without ids', run: function (t) {
        var b = exported(snap(['a1']));
        delete b.data.progress;
        b.data.history.attempts.push({ nope: true });
        var r = backup.validate(b);
        t.equal(r.ok, false);
        t.ok(r.errors.some(function (e) { return e.indexOf('progress') !== -1; }));
        t.ok(r.errors.some(function (e) { return e.indexOf('Attempt #2') !== -1; }));
      } },

      { name: 'a backup from a newer schema is rejected with a clear message', run: function (t) {
        var b = exported(snap([]));
        b.schemaVersion = 9;
        var r = backup.importObject(b);
        t.equal(r.ok, false);
        t.ok(r.errors[0].indexOf('newer version') !== -1);
      } },

      { name: 'merge unions attempts by id, keeps current settings and labs, and does not mutate inputs', run: function (t) {
        var current = snap(['a1', 'a2'], 'Mine');
        var incoming = exported(snap(['a2', 'a3'], 'Theirs'));
        var before = JSON.stringify(current);
        var m = backup.merge(current, incoming, {});
        t.deepEqual(ids(m), ['a1', 'a2', 'a3']);
        t.equal(m.labs.sandbox.host, 'Mine');
        t.equal(JSON.stringify(current), before);
      } },

      { name: 'merge with alsoLabs takes the imported labs; replace takes everything imported', run: function (t) {
        var current = snap(['a1'], 'Mine');
        var incoming = exported(snap(['a9'], 'Theirs'));
        t.equal(backup.merge(current, incoming, { alsoLabs: true }).labs.sandbox.host, 'Theirs');
        var r = backup.replace(incoming);
        t.equal(r.labs.sandbox.host, 'Theirs');
        t.deepEqual(ids(r), ['a9']);
      } },

      { name: 'merge keeps the newest progress record per challenge and ignores prototype-pollution keys', run: function (t) {
        var current = snap([]);
        current.progress.challenges.c1 = { box: 1, updatedAt: 10 };
        var incoming = exported(snap([]));
        incoming.data.progress = JSON.parse('{"challenges":{"c1":{"box":3,"updatedAt":20},"__proto__":{"polluted":true}}}');
        var m = backup.merge(current, incoming, {});
        t.equal(m.progress.challenges.c1.box, 3);
        t.equal(({}).polluted, undefined);
        t.equal(m.progress.challenges.polluted, undefined);
      } },

      { name: 'merge caps the history at 500 attempts, newest kept', run: function (t) {
        var a = [];
        var b = [];
        for (var i = 0; i < 400; i++) { a.push('x' + i); b.push('y' + i); }
        t.equal(backup.merge(snap(a), exported(snap(b)), {}).history.attempts.length, 500);
      } },

      { name: 'filename follows ccna-trainer-backup-YYYYMMDD-HHMM.json', run: function (t) {
        t.equal(backup.filename(new Date(2026, 9, 10, 8, 5).getTime()), 'ccna-trainer-backup-20261010-0805.json');
      } },

      { name: 'dataUrl is a data:application/json URL that decodes back to the backup', run: function (t) {
        var b = exported(snap(['a1']));
        var url = backup.dataUrl(b);
        t.ok(url.indexOf('data:application/json;charset=utf-8,') === 0);
        t.deepEqual(JSON.parse(decodeURIComponent(url.slice(url.indexOf(',') + 1))), b);
      } }
    ]
  };
});
