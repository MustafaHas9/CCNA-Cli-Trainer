// tests/unit/store-migration-002.test.js — a v1 single-router sandbox save becomes a v2 R1 + SW1 save (P2-10). [P2-10]
CT.define('tests/unit/store-migration-002.test', [
  'store/migrations/002-multi-device', 'store/persist', 'store/storage', 'store/schema'
], function (mig, persist, storage, schema) {
  'use strict';

  function v1Save() {
    return {
      presetId: 'r1-only',
      devices: [{ id: 'dev-r1', role: 'R1', model: 'cisco-2911', runningText: 'hostname Edge\ninterface GigabitEthernet0/0\n no shutdown', startupText: 'hostname Old', flash: {} }],
      links: [],
      layout: { 'dev-r1': { x: 220, y: 180 } },
      nextIds: { device: 2, link: 1 }
    };
  }

  function fakeBackend() {
    var map = {};
    return {
      map: map,
      get length() { return Object.keys(map).length; },
      key: function (i) { return Object.keys(map)[i]; },
      getItem: function (k) { return k in map ? map[k] : null; },
      setItem: function (k, v) { map[k] = String(v); },
      removeItem: function (k) { delete map[k]; }
    };
  }

  return {
    suite: 'store-migration-002',
    env: 'any',
    cases: [
      { name: 'migrate turns the single-router save into an r1-sw1 save and keeps R1\'s running and startup text', run: function (t) {
        var out = mig.migrate({ labSandbox: v1Save() }).labSandbox;
        t.equal(out.presetId, 'r1-sw1');
        t.deepEqual(out.devices.map(function (d) { return d.id; }), ['dev-r1', 'dev-sw1']);
        t.equal(out.devices[0].runningText, 'hostname Edge\ninterface GigabitEthernet0/0\n no shutdown');
        t.equal(out.devices[0].startupText, 'hostname Old');
        t.equal(out.devices[1].runningText, null, 'SW1 stays at factory defaults');
        t.deepEqual(out.links, [{ id: 'link-1', a: { device: 'dev-r1', port: 'GigabitEthernet0/0' }, b: { device: 'dev-sw1', port: 'FastEthernet0/1' }, cable: 'copper-straight' }]);
        t.deepEqual(out.layout['dev-r1'], { x: 220, y: 180 });
        t.deepEqual(out.layout['dev-sw1'], { x: 520, y: 180 });
        t.deepEqual(out.nextIds, { device: 3, link: 2 });
      } },

      { name: 'a missing sandbox save, or one that is already multi-device, is left alone', run: function (t) {
        t.deepEqual(mig.migrate({ labSandbox: null }), { labSandbox: null });
        var v2 = { presetId: 'r1-sw1', devices: [], links: [], layout: {}, nextIds: { device: 3, link: 2 } };
        t.deepEqual(mig.migrate({ labSandbox: v2 }).labSandbox, v2);
      } },

      { name: 'loading a stored v1 save through persist upgrades it and writes version 2', run: function (t) {
        var b = fakeBackend();
        var s = storage.create(b);
        var meta = schema.defaultFor('meta', 1, 'abc');
        meta.schemaVersion = 1;
        b.map[schema.KEYS.meta] = schema.wrap(meta);
        b.map[schema.KEYS.labSandbox] = schema.wrap(v1Save());

        var p = persist.create({ storage: s, now: function () { return 5; }, timers: { set: function () { return 1; }, clear: function () {} } });
        var res = p.load();
        t.ok(res.events.some(function (e) { return e.type === 'migrated' && e.from === 1 && e.to === 2; }));
        t.equal(p.get('labSandbox').presetId, 'r1-sw1');
        t.equal(p.get('meta').schemaVersion, 2);
        p.flush();
        t.equal(schema.unwrap(b.map[schema.KEYS.labSandbox]).data.presetId, 'r1-sw1');
        t.equal(schema.unwrap(b.map[schema.KEYS.meta]).data.schemaVersion, 2);
      } }
    ]
  };
});
