// tests/unit/sim-ping.test.js — ping planning: egress choice, ARP, return path, duplicate addresses (P2-08). [P2-08]
CT.define('tests/unit/sim-ping.test', [
  'sim/ping', 'sim/derive', 'sim/arp', 'model/lab', 'content/presets/r1-sw1', 'devices/cisco-2911', 'devices/cisco-2960'
], function (ping, derive, arp, labLib, preset, r2911, r2960) {
  'use strict';

  function lab(r1Ip, sw1Ip, gateway) {
    var l = labLib.createFromPreset(preset, { 'cisco-2911': r2911, 'cisco-2960': r2960 });
    var g = l.devices['dev-r1'].running.interfaces['GigabitEthernet0/0'];
    g.shutdown = false;
    if (r1Ip) g.ip = { address: r1Ip, mask: '255.255.255.0' };
    var v = l.devices['dev-sw1'].running.interfaces.Vlan1;
    v.shutdown = false;
    if (sw1Ip) v.ip = { address: sw1Ip, mask: '255.255.255.0' };
    l.devices['dev-sw1'].running.ip.defaultGateway = gateway || null;
    return l;
  }

  function plan(l, from, target) { return ping.plan(l, derive.deriveLab(l), from, target); }

  return {
    suite: 'sim-ping',
    env: 'any',
    cases: [
      { name: 'a directly connected neighbour answers; the first echo needs ARP', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        var p = plan(l, 'dev-r1', '192.168.1.2');
        t.equal(p.reachable, true);
        t.equal(p.arpNeeded, true);
        t.equal(p.target.device, 'dev-sw1');
        t.equal(p.source.ip, '192.168.1.1');
      } },

      { name: 'with an ARP entry the ping needs no resolution', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        arp.learn(l.devices['dev-r1'], '192.168.1.2', '0060.5C2B.8D00', 'GigabitEthernet0/0', 0);
        t.equal(plan(l, 'dev-r1', '192.168.1.2').arpNeeded, false);
      } },

      { name: 'an address on the device itself is reachable with no ARP', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        var p = plan(l, 'dev-r1', '192.168.1.1');
        t.equal(p.reachable, true);
        t.equal(p.arpNeeded, false);
      } },

      { name: 'no egress, an empty address, or a shut SVI means no answer', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        t.equal(plan(l, 'dev-r1', '10.9.9.9').reachable, false);
        t.equal(plan(l, 'dev-r1', '192.168.1.3').reachable, false);
        l.devices['dev-sw1'].running.interfaces.Vlan1.shutdown = true;
        t.equal(plan(l, 'dev-r1', '192.168.1.2').reachable, false);
      } },

      { name: 'a switch uses its default gateway for another subnet but cannot be answered without routing', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2', '192.168.1.1');
        var p = plan(l, 'dev-sw1', '10.0.0.1');
        t.equal(p.arpTarget, '192.168.1.1');
        t.equal(p.reachable, false);
        t.equal(plan(l, 'dev-sw1', '192.168.1.1').reachable, true);
      } },

      { name: 'the reply must come back into the sender\'s subnet', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        l.devices['dev-sw1'].running.interfaces.Vlan1.ip = { address: '192.168.1.130', mask: '255.255.255.252' };
        t.equal(plan(l, 'dev-r1', '192.168.1.130').reachable, false);
      } },

      { name: 'a duplicate address is reported on the device that holds it', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.1');
        var p = plan(l, 'dev-r1', '192.168.1.9');
        t.equal(p.reachable, false);
        t.equal(p.dupAddr.length, 1);
        t.equal(p.dupAddr[0].deviceId, 'dev-sw1');
        t.ok(p.dupAddr[0].text.indexOf('%IP-4-DUPADDR: Duplicate address 192.168.1.1 on Vlan1, sourced by ') === 0);
      } },

      { name: 'ARP tables list own addresses first, then learned ones with their age in minutes', run: function (t) {
        var l = lab('192.168.1.1', '192.168.1.2');
        var r1 = l.devices['dev-r1'];
        arp.learn(r1, '192.168.1.2', '0060.5C2B.8D00', 'GigabitEthernet0/0', 0);
        var rows = arp.table(r1, 125000);
        t.deepEqual(rows.map(function (r) { return r.ip + '/' + r.age; }), ['192.168.1.1/-', '192.168.1.2/2']);
      } }
    ]
  };
});
