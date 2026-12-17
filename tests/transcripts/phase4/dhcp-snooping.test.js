// tests/transcripts/phase4/dhcp-snooping.test.js — DHCP snooping trust, rogue servers and the binding table. [P4-13]
CT.define('tests/transcripts/phase4/dhcp-snooping.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  var POOL = 'ip dhcp excluded-address 10.1.1.1 10.1.1.10\nip dhcp pool LAN\nnetwork 10.1.1.0 255.255.255.0\ndefault-router 10.1.1.1';

  // R1 (server, Fa0/1), R2 (client, Fa0/2) and R3 (spare, Fa0/3) on one switch.
  function lab() {
    var h = harness.create({ preset: 'ospf-lan' });
    ['R1', 'R2', 'R3', 'SW1'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\n'); });
    config(h, 'R1', 'interface g0/0\nip address 10.1.1.1 255.255.255.0\nno shutdown\n' + POOL);
    return h;
  }

  function client(h) { config(h, 'R2', 'interface g0/0\nip address dhcp\nno shutdown'); h.advance(6000); }

  return {
    suite: 'phase4-dhcp-snooping',
    env: 'any',
    cases: [
      { name: 'without snooping the client gets an address through the switch', run: function (t) {
        var h = lab(); client(h);
        t.ok(/10\.1\.1\.11/.test(last(h, 'R2', 'show ip interface brief')), h.screen('R2'));
      } },
      { name: 'snooping blocks the server until its port is trusted', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ip dhcp snooping vlan 1\nip dhcp snooping');
        client(h);
        t.ok(!/10\.1\.1\.11/.test(last(h, 'R2', 'show ip interface brief')), h.screen('R2'));
        config(h, 'SW1', 'interface fa0/1\nip dhcp snooping trust');
        h.advance(6000);
        t.ok(/10\.1\.1\.11/.test(last(h, 'R2', 'show ip interface brief')), h.screen('R2'));
      } },
      { name: 'a rogue server on an untrusted port is ignored', run: function (t) {
        var h = lab();
        config(h, 'R3', 'interface g0/0\nip address 10.1.1.3 255.255.255.0\nno shutdown\nip dhcp excluded-address 10.1.1.1 10.1.1.40\nip dhcp pool EVIL\nnetwork 10.1.1.0 255.255.255.0');
        config(h, 'R1', 'interface g0/0\nshutdown');
        config(h, 'SW1', 'ip dhcp snooping vlan 1\nip dhcp snooping\ninterface fa0/1\nip dhcp snooping trust');
        client(h);
        t.ok(!/10\.1\.1\.4\d/.test(last(h, 'R2', 'show ip interface brief')), h.screen('R2'));
      } },
      { name: 'Dynamic ARP Inspection drops ARP from hosts without a binding', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ip dhcp snooping vlan 1\nno ip dhcp snooping information option\nip dhcp snooping\ninterface fa0/1\nip dhcp snooping trust\nip arp inspection trust');
        client(h);
        config(h, 'R3', 'interface g0/0\nip address 10.1.1.3 255.255.255.0\nno shutdown');
        config(h, 'SW1', 'ip arp inspection vlan 1');
        h.type('R2', 'ping 10.1.1.1\n'); h.advance(4000);
        t.ok(h.screen('R2').split('ping 10.1.1.1').pop().indexOf('!!!!') !== -1, h.screen('R2'));
        h.type('R3', 'ping 10.1.1.1\n'); h.advance(4000);
        t.ok(h.screen('R3').split('ping 10.1.1.1').pop().indexOf('Success rate is 0 percent') !== -1, h.screen('R3'));
        var s = last(h, 'SW1', 'show ip arp inspection');
        t.ok(/1\s+Enabled\s+Active/.test(s) && /1\s+0\s+5\s+5\s+0/.test(s), s);
        t.ok(/Fa0\/1\s+Trusted/.test(last(h, 'SW1', 'show ip arp inspection interfaces')));
        var run = last(h, 'SW1', 'show running-config');
        t.ok(/ip arp inspection vlan 1/.test(run) && / ip arp inspection trust/.test(run), run);
      } },      { name: 'the binding table lists the lease on the untrusted client port', run: function (t) {
        var h = lab();
        config(h, 'SW1', 'ip dhcp snooping vlan 1\nno ip dhcp snooping information option\nip dhcp snooping\ninterface fa0/1\nip dhcp snooping trust\ninterface fa0/2\nip dhcp snooping limit rate 15');
        client(h);
        var b = last(h, 'SW1', 'show ip dhcp snooping binding');
        t.ok(/10\.1\.1\.11\s+\d+\s+dhcp-snooping\s+1\s+FastEthernet0\/2/.test(b) && /Total number of bindings: 1/.test(b), b);
        var s = last(h, 'SW1', 'show ip dhcp snooping');
        t.ok(/Switch DHCP snooping is enabled/.test(s) && /Insertion of option 82 is disabled/.test(s) && /FastEthernet0\/1\s+yes/.test(s) && /FastEthernet0\/2\s+no\s+no\s+15/.test(s), s);
        var run = last(h, 'SW1', 'show running-config');
        t.ok(/ip dhcp snooping vlan 1\nno ip dhcp snooping information option\nip dhcp snooping/.test(run) && / ip dhcp snooping trust/.test(run) && / ip dhcp snooping limit rate 15/.test(run), run);
      } }
    ]
  };
});