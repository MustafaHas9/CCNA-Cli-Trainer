// tests/transcripts/phase4/stp.test.js — root election, port roles, blocking and the show output. [P4-06]
CT.define('tests/transcripts/phase4/stp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function lab() {
    var h = harness.create({ preset: 'campus-redundant' });
    ['SW1', 'SW2'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\ninterface vlan 1\nno shut\nend\n'); });
    config(h, 'SW1', 'interface vlan 1\nip address 192.168.1.2 255.255.255.0');
    config(h, 'SW2', 'interface vlan 1\nip address 192.168.1.3 255.255.255.0');
    h.advance(5000);
    return h;
  }

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function pings(h) {
    h.type('SW1', 'ping 192.168.1.3\n');
    h.advance(1000);
    h.type('SW1', 'ping 192.168.1.3\n');
    h.advance(1000);
    return h.screen('SW1').split('ping 192.168.1.3').pop().indexOf('!!!!!') !== -1;
  }

  function row(out, port) { return out.split('\n').filter(function (l) { return l.indexOf(port + ' ') === 0; })[0] || ''; }

  return {
    suite: 'phase4-stp',
    env: 'any',
    cases: [
      { name: 'the lower MAC wins the election and the other switch blocks its second port', run: function (t) {
        var h = lab();
        var root = last(h, 'SW1', 'show spanning-tree');
        t.ok(root.indexOf('This bridge is the root') !== -1, root);
        t.ok(root.indexOf('  Spanning tree enabled protocol ieee\n  Root ID    Priority    32769\n') !== -1, root);
        var other = last(h, 'SW2', 'show spanning-tree vlan 1');
        t.ok(/^Gi0\/1\s+Root FWD 4\s+128\.25\s+P2p$/.test(row(other, 'Gi0/1')), other);
        t.ok(/^Gi0\/2\s+Altn BLK 4\s+128\.26\s+P2p$/.test(row(other, 'Gi0/2')), other);
        t.ok(other.indexOf('             Cost        4\n             Port        25 (GigabitEthernet0/1)\n') !== -1, other);
        t.ok(pings(h), h.screen('SW1'));
      } },

      { name: 'priority, cost and port priority change the outcome', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'interface g0/1\nspanning-tree cost 10');
        t.ok(row(last(h, 'SW2', 'show spanning-tree'), 'Gi0/2').indexOf('Root FWD') !== -1);
        config(h, 'SW2', 'interface g0/1\nno spanning-tree cost');
        config(h, 'SW1', 'interface g0/2\nspanning-tree port-priority 64');
        t.ok(row(last(h, 'SW2', 'show spanning-tree'), 'Gi0/2').indexOf('Root FWD') !== -1);
        config(h, 'SW2', 'spanning-tree vlan 1 root primary');
        var out = last(h, 'SW2', 'show spanning-tree');
        t.ok(out.indexOf('Priority    24577  (priority 24576 sys-id-ext 1)') !== -1, out);
        t.ok(out.indexOf('This bridge is the root') !== -1, out);
      } },

      { name: 'the blocked link takes over when the forwarding one goes down', run: function (t) {
        var h = lab();
        config(h, 'SW2', 'interface g0/1\nshutdown');
        var out = last(h, 'SW2', 'show spanning-tree');
        t.ok(row(out, 'Gi0/2').indexOf('Root FWD') !== -1, out);
        t.ok(pings(h), h.screen('SW1'));
      } },

      { name: 'trunk output lists a VLAN as forwarding only where spanning tree allows it', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'vlan 10\nexit\ninterface range g0/1 - 2\nswitchport mode trunk');
        config(h, 'SW2', 'vlan 10\nexit\ninterface range g0/1 - 2\nswitchport mode trunk');
        var out = last(h, 'SW2', 'show interfaces trunk').split('not pruned')[1];
        t.ok(/Gi0\/1\s+1,10/.test(out), out);
        t.ok(/Gi0\/2\s+none/.test(out), out);
        config(h, 'SW2', 'spanning-tree vlan 10 root primary');
        t.ok(last(h, 'SW2', 'show spanning-tree vlan 10').indexOf('This bridge is the root') !== -1);
        t.ok(last(h, 'SW2', 'show spanning-tree vlan 1').indexOf('This bridge is the root') === -1);
      } },

      { name: 'bad values are refused and settings survive a reload', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\nspanning-tree vlan 1 priority 1000\n');
        t.ok(h.screen('SW1').indexOf('% Bridge Priority must be in increments of 4096.') !== -1);
        h.type('SW1', 'spanning-tree mode rapid-pvst\nspanning-tree vlan 1 priority 8192\ninterface f0/2\nspanning-tree portfast\nend\n');
        t.ok(h.screen('SW1').indexOf('%Portfast has been configured on FastEthernet0/2') !== -1);
        var out = last(h, 'SW1', 'show running-config');
        t.ok(out.indexOf('spanning-tree mode rapid-pvst\nspanning-tree extend system-id\nspanning-tree vlan 1 priority 8192\n') !== -1, out);
        h.type('SW1', 'write memory\nreload\n\n');
        h.advance(15000);
        t.equal(h.device('SW1').running.stp.priority[1], 8192);
        t.equal(h.device('SW1').running.stp.mode, 'rapid-pvst');
        t.equal(h.device('SW1').running.interfaces['FastEthernet0/2'].stp.portfast, true);
      } }
    ]
  };
});
