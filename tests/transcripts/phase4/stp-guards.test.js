// tests/transcripts/phase4/stp-guards.test.js — root guard, loop guard, BPDU filter and storm control. [P4-20]
CT.define('tests/transcripts/phase4/stp-guards.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }
  function last(h, role, command) { h.type(role, command + '\n'); h.advance(2000); return h.screen(role).split('#' + command).pop(); }

  // SW1 -- SW2 -- SW3 chain (vtp-chain preset). SW1 has priority 4096 and is root; SW3 gets a better priority later.
  function lab() {
    var h = harness.create({ preset: 'vtp-chain' });
    ['SW1', 'SW2', 'SW3'].forEach(function (r) { h.open(r); h.type(r, 'enable\nterminal length 0\n'); });
    config(h, 'SW1', 'spanning-tree vlan 1 priority 4096\ninterface g0/1\nswitchport mode trunk');
    config(h, 'SW2', 'interface g0/1\nswitchport mode trunk\ninterface g0/2\nswitchport mode trunk');
    config(h, 'SW3', 'interface g0/1\nswitchport mode trunk');
    h.advance(5000);
    return h;
  }

  return {
    suite: 'phase4-stp-guards',
    env: 'any',
    cases: [
      { name: 'root guard blocks a superior BPDU and releases it again', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'interface g0/2\nspanning-tree guard root');
        var before = last(h, 'SW2', 'show spanning-tree inconsistentports');
        t.ok(/Number of inconsistent ports \(segment\) in the system : 0/.test(before), before);
        config(h, 'SW3', 'spanning-tree vlan 1 priority 0');
        var after = last(h, 'SW2', 'show spanning-tree inconsistentports');
        t.ok(/VLAN0001\s+GigabitEthernet0\/2\s+Root Inconsistent/.test(after) && /: 1/.test(after), after);
        var st = last(h, 'SW2', 'show spanning-tree vlan 1');
        t.ok(/Gi0\/2\s+Desg BKN\*4\s+128\.26\s+P2p \*ROOT_Inc/.test(st), st);
        t.ok(/ROOTGUARD_BLOCK: Root guard blocking port GigabitEthernet0\/2 on VLAN0001\./.test(h.screen('SW2')), h.screen('SW2'));
        config(h, 'SW3', 'no spanning-tree vlan 1 priority');
        var gone = last(h, 'SW2', 'show spanning-tree inconsistentports');
        t.ok(/: 0/.test(gone), gone);
        t.ok(/ROOTGUARD_UNBLOCK: Root guard unblocking port GigabitEthernet0\/2 on VLAN0001\./.test(h.screen('SW2')), h.screen('SW2'));
      } },
      { name: 'guards and filters appear in running-config and the global defaults in the summary', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'spanning-tree loopguard default\nspanning-tree portfast bpdufilter default\ninterface g0/2\nspanning-tree guard root\nspanning-tree bpdufilter enable\ninterface g0/1\nspanning-tree guard loop');
        var r = last(h, 'SW2', 'show running-config');
        t.ok(/spanning-tree loopguard default/.test(r) && /spanning-tree portfast bpdufilter default/.test(r), r);
        t.ok(/interface GigabitEthernet0\/2[\s\S]*?spanning-tree guard root\s+spanning-tree bpdufilter enable/.test(r), r);
        var s = last(h, 'SW2', 'show spanning-tree summary');
        t.ok(/Loopguard Default\s+is enabled/.test(s) && /Portfast BPDU Filter Default is enabled/.test(s) && /PortFast BPDU Guard Default\s+is disabled/.test(s), s);
        t.ok(/VLAN0001\s+0\s+0\s+0\s+\d\s+\d/.test(s), s);
      } },
      { name: 'a BPDU-filtered link hides the neighbour from spanning tree', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'interface g0/2\nspanning-tree bpdufilter enable');
        config(h, 'SW3', 'spanning-tree vlan 1 priority 0');
        var st = last(h, 'SW2', 'show spanning-tree vlan 1');
        t.ok(/Root ID\s+Priority\s+4097/.test(st), st);
        config(h, 'SW2', 'interface g0/2\nno spanning-tree bpdufilter');
        var st2 = last(h, 'SW2', 'show spanning-tree vlan 1');
        t.ok(/Root ID\s+Priority\s+1/.test(st2), st2);
      } },
      { name: 'BPDU guard does not fire on a BPDU-filtered port', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'interface g0/2\nswitchport mode access\nspanning-tree portfast\nspanning-tree bpduguard enable\nspanning-tree bpdufilter enable');
        h.advance(5000);
        var b = last(h, 'SW2', 'show interfaces g0/2 status');
        t.ok(!/err-disabled/.test(b), b);
      } },
      { name: 'storm-control configures levels and action and shows them', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'interface fa0/5\nstorm-control broadcast level 50 30\nstorm-control multicast level 70.5\nstorm-control action shutdown');
        var r = last(h, 'SW1', 'show running-config');
        t.ok(/storm-control broadcast level 50\.00 30\.00/.test(r) && /storm-control multicast level 70\.50/.test(r) && /storm-control action shutdown/.test(r), r);
        var s = last(h, 'SW1', 'show storm-control broadcast');
        t.ok(/Fa0\/5\s+Link Down\s+50\.00%\s+30\.00%\s+0\.00%/.test(s), s);
        var bad = last(h, 'SW1', 'conf t\ninterface fa0/5\nstorm-control broadcast level 150');
        t.ok(/Invalid storm control level/.test(bad), bad);
        config(h, 'SW1', 'interface fa0/5\nno storm-control broadcast level\nno storm-control action');
        var r2 = last(h, 'SW1', 'show running-config');
        t.ok(!/storm-control broadcast/.test(r2) && !/storm-control action/.test(r2) && /storm-control multicast/.test(r2), r2);
      } }
    ]
  };
});