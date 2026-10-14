// tests/unit/store-storage.test.js — storage wrapper: real/fake backends, memory fallback, quota (P1-15). [P1-15]
CT.define('tests/unit/store-storage.test', ['store/storage'], function (storage) {
  'use strict';

  function fakeBackend(opts) {
    opts = opts || {};
    var map = {};
    return {
      map: map,
      get length() { return Object.keys(map).length; },
      key: function (i) { return Object.keys(map)[i]; },
      getItem: function (k) { if (opts.throwOnGet) throw new Error('denied'); return k in map ? map[k] : null; },
      setItem: function (k, v) {
        if (opts.throwOnSet) throw new Error('denied');
        if (opts.quota) { var e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
        map[k] = String(v);
      },
      removeItem: function (k) { delete map[k]; }
    };
  }

  return {
    suite: 'store-storage',
    env: 'any',
    cases: [
      { name: 'a working backend stays in local mode and round-trips values', run: function (t) {
        var s = storage.create(fakeBackend());
        t.equal(s.mode(), 'local');
        s.set('k', 'v');
        t.equal(s.get('k'), 'v');
        t.equal(s.get('missing'), null);
        t.deepEqual(s.keys(), ['k']);
        s.remove('k');
        t.equal(s.get('k'), null);
      } },
      { name: 'a backend that throws on access drops to memory mode and still works', run: function (t) {
        var s = storage.create(fakeBackend({ throwOnSet: true }));
        t.equal(s.mode(), 'memory');
        s.set('k', 'v');
        t.equal(s.get('k'), 'v');
      } },
      { name: 'no backend at all is memory mode', run: function (t) {
        t.equal(storage.create(null).mode(), 'memory');
      } },
      { name: 'a backend that starts throwing later degrades to memory mode', run: function (t) {
        var b = fakeBackend();
        var s = storage.create(b);
        b.getItem = function () { throw new Error('gone'); };
        t.equal(s.get('k'), null);
        t.equal(s.mode(), 'memory');
      } },
      { name: 'a quota error is reported, not swallowed, and does not change mode', run: function (t) {
        var b = fakeBackend();
        var s = storage.create(b);
        b.setItem = function () { var e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
        var r = s.set('k', 'v');
        t.equal(r.ok, false);
        t.equal(r.quota, true);
        t.equal(s.mode(), 'local');
      } }
    ]
  };
});
