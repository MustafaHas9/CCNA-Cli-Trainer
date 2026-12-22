// tests/challenges/lab-progress.test.js — unfinished lab work survives a reload, for every lab. [P3-04]
CT.define('tests/challenges/lab-progress.test', [
  'app/challenge-env', 'app/lab-catalog', 'app/lab-progress', 'sim/clock', 'store/backup'
], function (challengeEnv, catalog, progress, clockLib, backup) {
  'use strict';

  var env = challengeEnv.collect();

  function open(lab, saved) {
    var clock = clockLib.createVirtualClock();
    var handle = catalog.open(lab, { env: env, clock: clock, settings: {}, saved: saved });
    clock.advance(60000);
    return { handle: handle, clock: clock };
  }

  function type(o, role, line) {
    var s = o.handle.runtime.byRole(role).session;
    line.split('').forEach(function (ch) { s.insertChar(ch); });
    s.submit();
    o.clock.advance(10000);
  }

  function solve(o, lab) {
    var pcs = lab.devices.filter(function (d) { return d.model === 'pc'; }).map(function (d) { return d.name; });
    Object.keys(lab.solution).forEach(function (role) {
      (pcs.indexOf(role) === -1 ? ['enable'].concat(lab.solution[role]) : lab.solution[role]).forEach(function (line) { type(o, role, line); });
    });
    o.clock.advance(60000);
  }

  function failures(o) {
    return catalog.grade(o.handle, env).map(function (r, i) { return r && !r.pass ? (i + 1) + ': ' + r.failed.join(', ') : null; }).filter(Boolean);
  }

  var cases = catalog.collect().map(function (lab) {
    return { name: lab.id + ': a solved lab still passes after saving and reopening', run: function (t) {
      var first = open(lab);
      solve(first, lab);
      var work = JSON.parse(JSON.stringify(progress.capture(first.handle, env.registry)));
      var again = open(lab, work);
      t.equal(failures(again).join(' | '), failures(first).join(' | '));
    } };
  });

  cases.push({ name: 'importing a backup keeps the higher best score and the newer work', run: function (t) {
    var mine = { progress: { challenges: {}, labs: { a: { best: 3, work: 'old', updatedAt: 1 } } }, history: { attempts: [] } };
    var file = { data: { progress: { challenges: {}, labs: { a: { best: 1, work: 'new', updatedAt: 2 }, b: { best: 2, updatedAt: 2 } } }, history: { attempts: [] } } };
    var labs = backup.merge(mine, file).progress.labs;
    t.equal(labs.a.best, 3);
    t.equal(labs.a.work, 'new');
    t.equal(labs.b.best, 2);
  } });

  function fakePersist() {
    var data = { progress: { challenges: {}, labs: {} } };
    var t = 1000;
    return { get: function () { return data.progress; }, set: function (name, value) { data[name] = value; }, now: function () { return t++; } };
  }

  cases.push({ name: 'finishing a lab stores how it went and drops the unfinished work', run: function (t) {
    var store = progress.store(fakePersist());
    store.saveWork('x', { devices: [], answers: {}, elapsed: 5, seed: 1, flags: { hint: true, solution: false } });
    t.ok(store.get('x').work, 'work is saved while in progress');
    store.saveDone('x', { at: 1, elapsed: 700000, minutes: 10, overTime: true, hints: true, solution: false });
    var rec = store.get('x');
    t.equal(rec.work, null, 'no unfinished work left, so the lab is no longer "in progress"');
    t.equal(rec.done.overTime, true);
    t.equal(rec.done.hints, true);
    t.equal(rec.done.solution, false);
  } });

  cases.push({ name: 'a backup merge does not bring old unfinished work back over a finished lab', run: function (t) {
    var mine = { progress: { challenges: {}, labs: { a: { best: 5, work: null, done: { overTime: false }, updatedAt: 5 } } }, history: { attempts: [] } };
    var file = { data: { progress: { challenges: {}, labs: { a: { best: 2, work: { elapsed: 1 }, updatedAt: 2 } } }, history: { attempts: [] } } };
    var rec = backup.merge(mine, file).progress.labs.a;
    t.equal(rec.work, null, 'the older work is not restored');
    t.ok(rec.done, 'the completion is kept');
  } });

  return { suite: 'lab-progress', env: 'any', cases: cases };
});
