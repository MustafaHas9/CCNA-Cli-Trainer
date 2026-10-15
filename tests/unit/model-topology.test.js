// tests/unit/model-topology.test.js — link graph rules, peers, free ports and LabSave round trip (P2-02). [P2-02]
CT.define('tests/unit/model-topology.test', [
  'model/lab', 'model/topology', 'content/presets/r1-sw1', 'devices/cisco-2911', 'devices/cisco-2960', 'tests/lib/harness'
], function (labLib, topology, preset, r2911, r2960, harness) {
  'use strict';

  var PROFILES = { 'cisco-2911': r2911, 'cisco-2960': r2960 };
  var G00 = 'GigabitEthernet0/0';
  var FA1 = 'FastEthernet0/1';

  function fresh() { return labLib.createFromPreset(preset, PROFILES); }
  function emptyLab() {
    var lab = fresh();
    topology.removeLink(lab, 'link-1');
    return lab;
  }

  return {
    suite: 'model-topology',
    env: 'any',
    cases: [
      { name: 'the r1-sw1 preset links R1 Gi0/0 to SW1 Fa0/1', run: function (t) {
        var lab = fresh();
        t.equal(lab.links.length, 1);
        t.deepEqual(topology.peerOf(lab, 'dev-r1', G00), { device: 'dev-sw1', port: FA1 });
        t.deepEqual(topology.peerOf(lab, 'dev-sw1', FA1), { device: 'dev-r1', port: G00 });
        t.equal(topology.peerOf(lab, 'dev-r1', 'GigabitEthernet0/1'), null);
      } },

      { name: 'addLink rejects a port that is already in use', run: function (t) {
        var lab = fresh();
        var r = topology.addLink(lab, { device: 'dev-r1', port: G00 }, { device: 'dev-sw1', port: 'FastEthernet0/2' });
        t.equal(r.ok, false);
        t.ok(r.error.indexOf('already connected') !== -1);
        t.equal(lab.links.length, 1);
      } },

      { name: 'addLink rejects an unknown port and an unknown device', run: function (t) {
        var lab = emptyLab();
        t.equal(topology.addLink(lab, { device: 'dev-r1', port: 'GigabitEthernet0/9' }, { device: 'dev-sw1', port: FA1 }).ok, false);
        t.equal(topology.addLink(lab, { device: 'dev-r1', port: 'Vlan1' }, { device: 'dev-sw1', port: FA1 }).ok, false);
        t.equal(topology.addLink(lab, { device: 'dev-zz', port: G00 }, { device: 'dev-sw1', port: FA1 }).ok, false);
        t.equal(lab.links.length, 0);
      } },

      { name: 'addLink rejects a link from a device to itself', run: function (t) {
        var lab = emptyLab();
        var r = topology.addLink(lab, { device: 'dev-r1', port: G00 }, { device: 'dev-r1', port: 'GigabitEthernet0/1' });
        t.equal(r.ok, false);
        t.ok(r.error.indexOf('itself') !== -1);
      } },

      { name: 'addLink/removeLink assign sequential ids and bump the lab version', run: function (t) {
        var lab = emptyLab();
        var v = lab.version;
        var r = topology.addLink(lab, { device: 'dev-r1', port: 'GigabitEthernet0/1' }, { device: 'dev-sw1', port: 'FastEthernet0/2' });
        t.equal(r.link.id, 'link-2');
        t.equal(r.link.cable, 'copper-straight');
        t.ok(lab.version > v);
        t.equal(topology.removeLink(lab, 'link-2'), true);
        t.equal(topology.removeLink(lab, 'link-2'), false);
      } },

      { name: 'freePorts lists unconnected physical ports and never the SVI', run: function (t) {
        var lab = fresh();
        t.deepEqual(topology.freePorts(lab, 'dev-r1'), ['GigabitEthernet0/1', 'GigabitEthernet0/2']);
        var sw = topology.freePorts(lab, 'dev-sw1');
        t.equal(sw.length, 25);
        t.ok(sw.indexOf(FA1) === -1 && sw.indexOf('Vlan1') === -1);
      } },

      { name: 'the harness opens both consoles, and typing on R1 leaves SW1 untouched', run: function (t) {
        var h = harness.create({ preset: 'r1-sw1' });
        h.open('R1');
        h.open('SW1');
        var before = h.screen('SW1');
        h.type('R1', 'enable\nconf t\nhostname Edge\n');
        t.equal(h.screen('SW1'), before);
        t.ok(h.screen('R1').indexOf('Edge(config)#') !== -1);
        t.ok(h.screen('SW1').indexOf('Switch>') !== -1);
        h.type('SW1', 'enable\n');
        t.ok(h.screen('R1').indexOf('Switch#') === -1);
      } },

      { name: 'LabSave serialize -> deserialize keeps ids, links, layout and startup config', run: function (t) {
        var lab = fresh();
        lab.devices['dev-r1'].startupText = 'hostname Saved';
        var save = labLib.serialize(lab, function (d) { return 'hostname ' + d.role; });
        var back = labLib.deserialize(JSON.parse(JSON.stringify(save)), PROFILES);
        t.deepEqual(Object.keys(back.lab.devices), ['dev-r1', 'dev-sw1']);
        t.deepEqual(back.lab.links, lab.links);
        t.deepEqual(back.lab.layout, lab.layout);
        t.deepEqual(back.lab.nextIds, lab.nextIds);
        t.equal(back.lab.devices['dev-r1'].startupText, 'hostname Saved');
        t.equal(back.runningTexts['dev-sw1'], 'hostname SW1');
        t.deepEqual(labLib.serialize(back.lab, function (d) { return back.runningTexts[d.id]; }), save);
      } }
    ]
  };
});
