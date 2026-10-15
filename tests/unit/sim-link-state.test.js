// tests/unit/sim-link-state.test.js — speed/duplex negotiation truth table and derived port/SVI state (P2-03). [P2-03]
CT.define('tests/unit/sim-link-state.test', [
  'sim/link-state', 'sim/derive', 'model/lab', 'content/presets/r1-sw1', 'devices/cisco-2911', 'devices/cisco-2960'
], function (linkState, derive, labLib, preset, r2911, r2960) {
  'use strict';

  var R1_CAPS = [10, 100, 1000];
  var SW1_CAPS = [10, 100];

  function end(speed, duplex, extra) {
    var e = { admin: 'up', booting: false, speed: speed, duplex: duplex, caps: null };
    Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function r1(speed, duplex, extra) { var e = end(speed, duplex, extra); e.caps = R1_CAPS; return e; }
  function sw1(speed, duplex, extra) { var e = end(speed, duplex, extra); e.caps = SW1_CAPS; return e; }

  function oper(o) { return o.speed + '/' + o.duplex; }

  // [#, R1 speed, R1 duplex, SW1 speed, SW1 duplex, R1 oper | null, SW1 oper | null, mismatch]
  var TABLE = [
    [1, 'auto', 'auto', 'auto', 'auto', '100/full', '100/full', false],
    [2, 100, 'full', 'auto', 'auto', '100/full', '100/half', true],
    [3, 100, 'full', 100, 'full', '100/full', '100/full', false],
    [4, 10, 'half', 'auto', 'auto', '10/half', '10/half', false],
    [5, 1000, 'auto', 'auto', 'auto', null, null, false],
    [6, 'auto', 'auto', 10, 'auto', '10/full', '10/full', false],
    [7, 100, 'auto', 10, 'auto', null, null, false],
    [8, 'auto', 'half', 'auto', 'auto', '100/half', '100/half', false],
    [9, 100, 'full', 10, 'full', null, null, false],
    [10, 'auto', 'auto', 100, 'full', '100/half', '100/full', true]
  ];

  var cases = TABLE.map(function (row) {
    return { name: 'truth table #' + row[0] + ': R1 ' + row[1] + '/' + row[2] + ' vs SW1 ' + row[3] + '/' + row[4], run: function (t) {
      var r = linkState.resolve(r1(row[1], row[2]), sw1(row[3], row[4]));
      t.equal(r.up, row[5] !== null);
      if (row[5] === null) return;
      t.equal(oper(r.a), row[5]);
      t.equal(oper(r.b), row[6]);
      t.equal(r.mismatch, row[7]);
    } };
  });

  cases.push({ name: 'the (a-) markers follow what is set to auto', run: function (t) {
    var r = linkState.resolve(r1('auto', 'auto'), sw1('auto', 'auto'));
    t.ok(r.b.speedAuto && r.b.duplexAuto);
    var forced = linkState.resolve(r1(100, 'full'), sw1('auto', 'auto'));
    t.ok(!forced.a.speedAuto && !forced.a.duplexAuto);
    t.ok(forced.b.speedAuto && forced.b.duplexAuto);
  } });

  cases.push({ name: 'an admin-down end or a booting device takes the link down', run: function (t) {
    t.equal(linkState.resolve(r1('auto', 'auto', { admin: 'down' }), sw1('auto', 'auto')).up, false);
    t.equal(linkState.resolve(r1('auto', 'auto'), sw1('auto', 'auto', { admin: 'down' })).up, false);
    t.equal(linkState.resolve(r1('auto', 'auto'), sw1('auto', 'auto', { booting: true })).up, false);
  } });

  cases.push({ name: '1000 Mb/s is always full duplex', run: function (t) {
    var g = linkState.resolve(r1(1000, 'auto'), { admin: 'up', booting: false, speed: 'auto', duplex: 'auto', caps: [10, 100, 1000] });
    t.equal(oper(g.a), '1000/full');
    t.equal(oper(g.b), '1000/full');
  } });

  function labWith(setup) {
    var lab = labLib.createFromPreset(preset, { 'cisco-2911': r2911, 'cisco-2960': r2960 });
    setup(lab.devices['dev-r1'].running.interfaces['GigabitEthernet0/0'], lab.devices['dev-sw1'].running.interfaces['FastEthernet0/1'], lab);
    return derive.deriveLab(lab);
  }

  cases.push({ name: 'rows 11 and 12: shutdown on either end', run: function (t) {
    var d = labWith(function (g, f) { g.shutdown = false; f.shutdown = false; });
    t.equal(d['dev-r1']['GigabitEthernet0/0'].status, 'up');
    t.equal(d['dev-sw1']['FastEthernet0/1'].portStatus, 'connected');

    d = labWith(function (g, f) { g.shutdown = true; f.shutdown = false; });
    t.equal(d['dev-r1']['GigabitEthernet0/0'].status, 'administratively down');
    t.equal(d['dev-sw1']['FastEthernet0/1'].portStatus, 'notconnect');
    t.equal(d['dev-sw1']['FastEthernet0/1'].status, 'down');

    d = labWith(function (g, f) { g.shutdown = false; f.shutdown = true; });
    t.equal(d['dev-r1']['GigabitEthernet0/0'].status, 'down');
    t.equal(d['dev-r1']['GigabitEthernet0/0'].protocol, 'down');
    t.equal(d['dev-sw1']['FastEthernet0/1'].portStatus, 'disabled');
  } });

  cases.push({ name: 'a router port is down until it is unshut; the peer sees notconnect', run: function (t) {
    var d = labWith(function () {});
    t.equal(d['dev-r1']['GigabitEthernet0/0'].status, 'administratively down');
    t.equal(d['dev-sw1']['FastEthernet0/1'].portStatus, 'notconnect');
    t.deepEqual(d['dev-r1']['GigabitEthernet0/0'].peer, { device: 'dev-sw1', port: 'FastEthernet0/1' });
  } });

  cases.push({ name: 'a booting device brings its links down', run: function (t) {
    var d = labWith(function (g, f, lab) { g.shutdown = false; lab.devices['dev-sw1'].runtime.state = 'booting'; });
    t.equal(d['dev-r1']['GigabitEthernet0/0'].status, 'down');
  } });

  cases.push({ name: 'switch Vlan1: admin down, up/down with no up port, up/up once a port is up', run: function (t) {
    var d = labWith(function () {});
    t.equal(d['dev-sw1'].Vlan1.status, 'administratively down');
    t.equal(d['dev-sw1'].Vlan1.protocol, 'down');

    d = labWith(function (g, f, lab) { lab.devices['dev-sw1'].running.interfaces.Vlan1.shutdown = false; });
    t.equal(d['dev-sw1'].Vlan1.status, 'up');
    t.equal(d['dev-sw1'].Vlan1.protocol, 'down');

    d = labWith(function (g, f, lab) { g.shutdown = false; lab.devices['dev-sw1'].running.interfaces.Vlan1.shutdown = false; });
    t.equal(d['dev-sw1'].Vlan1.status, 'up');
    t.equal(d['dev-sw1'].Vlan1.protocol, 'up');
  } });

  cases.push({ name: 'router Vlan1 stays inert: administratively down, then down/down', run: function (t) {
    var d = labWith(function () {});
    t.equal(d['dev-r1'].Vlan1.status, 'administratively down');
    d = labWith(function (g, f, lab) { lab.devices['dev-r1'].running.interfaces.Vlan1.shutdown = false; });
    t.equal(d['dev-r1'].Vlan1.status, 'down');
    t.equal(d['dev-r1'].Vlan1.protocol, 'down');
  } });

  cases.push({ name: 'a duplex mismatch keeps the protocol up and is flagged on both ends', run: function (t) {
    var d = labWith(function (g, f) { g.shutdown = false; g.speed = 100; g.duplex = 'full'; });
    var a = d['dev-r1']['GigabitEthernet0/0'];
    var b = d['dev-sw1']['FastEthernet0/1'];
    t.equal(a.protocol, 'up');
    t.ok(a.mismatch && b.mismatch);
    t.equal(oper(b.oper), '100/half');
  } });

  return { suite: 'sim-link-state', env: 'any', cases: cases };
});
