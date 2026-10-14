// tests/unit/model-ifname.test.js — interface name parsing tests against the 2911 profile. [P1-04]
CT.define('tests/unit/model-ifname.test', ['model/ifname', 'devices/cisco-2911'], function (ifname, r2911) {
  'use strict';
  return {
    suite: 'model-ifname',
    env: 'any',
    cases: [
      { name: 'g0/0', run: function (t) { t.deepEqual(ifname.parse('g0/0', r2911), { ok: true, name: 'GigabitEthernet0/0' }); } },
      { name: 'gi 0/0 (with space)', run: function (t) { t.deepEqual(ifname.parse('gi 0/0', r2911), { ok: true, name: 'GigabitEthernet0/0' }); } },
      { name: 'full name, no space', run: function (t) { t.deepEqual(ifname.parse('GigabitEthernet0/0', r2911), { ok: true, name: 'GigabitEthernet0/0' }); } },
      { name: 'uppercase prefix', run: function (t) { t.deepEqual(ifname.parse('GIG0/0', r2911), { ok: true, name: 'GigabitEthernet0/0' }); } },
      { name: 'unknown type on this profile (f0/1)', run: function (t) {
        var r = ifname.parse('f0/1', r2911);
        t.equal(r.ok, false);
        t.equal(r.column, 0);
      } },
      { name: 'port out of range (g0/3)', run: function (t) {
        var r = ifname.parse('g0/3', r2911);
        t.equal(r.ok, false);
        t.equal(r.column, 3);
      } },
      { name: 'vlan 1 (with space)', run: function (t) { t.deepEqual(ifname.parse('vlan 1', r2911), { ok: true, name: 'Vlan1' }); } },
      { name: 'vl1 (no space)', run: function (t) { t.deepEqual(ifname.parse('vl1', r2911), { ok: true, name: 'Vlan1' }); } },
      { name: 'short form', run: function (t) { t.equal(ifname.short('GigabitEthernet0/0', r2911), 'Gi0/0'); } },
      { name: 'cdp short form', run: function (t) { t.equal(ifname.cdpShort('GigabitEthernet0/0', r2911), 'Gig 0/0'); } },
      { name: 'vlan short form', run: function (t) { t.equal(ifname.short('Vlan1', r2911), 'Vl1'); } }
    ]
  };
});
