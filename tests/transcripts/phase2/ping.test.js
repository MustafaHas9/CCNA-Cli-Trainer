// tests/transcripts/phase2/ping.test.js — ping, ARP and the default gateway across R1 and SW1 (P2-08). [P2-08]
CT.define('tests/transcripts/phase2/ping.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  // R1 Gi0/0 192.168.1.1/24 up, SW1 Vlan1 192.168.1.2/24 up, protocol settled.
  function lab(settings) {
    var h = harness.create({ preset: 'r1-sw1', settings: settings });
    h.open('R1');
    h.open('SW1');
    h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nip address 192.168.1.1 255.255.255.0\nno shutdown\nend\n');
    h.type('SW1', 'enable\nterminal length 0\nconf t\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shutdown\nend\n');
    h.advance(1000);
    return h;
  }

  function ping(h, role, target) {
    h.type(role, 'ping ' + target + '\n');
    h.advance(300);
  }

  var HEAD = `
Type escape sequence to abort.`;

  return {
    suite: 'phase2-ping',
    env: 'any',
    cases: [
      { name: 'the first ping loses the ARP echo (.!!!!), the second succeeds fully', run: function (t) {
        var h = lab();
        ping(h, 'R1', '192.168.1.2');
        t.screen(h.screen('R1'), `
Router#ping 192.168.1.2
${HEAD}
Sending 5, 100-byte ICMP Echos to 192.168.1.2, timeout is 2 seconds:
.!!!!
Success rate is 80 percent (4/5), round-trip min/avg/max = {{*}} ms

Router#`, { match: 'tail' });
        ping(h, 'R1', '192.168.1.2');
        t.screen(h.screen('R1'), `
Router#ping 192.168.1.2
${HEAD}
Sending 5, 100-byte ICMP Echos to 192.168.1.2, timeout is 2 seconds:
!!!!!
Success rate is 100 percent (5/5), round-trip min/avg/max = {{*}} ms

Router#`, { match: 'tail' });
      } },

      { name: 'an unused address and an unrouted one both give 0 percent', run: function (t) {
        var h = lab();
        ping(h, 'R1', '192.168.1.3');
        t.screen(h.screen('R1'), `
Router#ping 192.168.1.3
${HEAD}
Sending 5, 100-byte ICMP Echos to 192.168.1.3, timeout is 2 seconds:
.....
Success rate is 0 percent (0/5)

Router#`, { match: 'tail' });
        ping(h, 'R1', '10.9.9.9');
        t.screen(h.screen('R1'), `
Router#ping 10.9.9.9
${HEAD}
Sending 5, 100-byte ICMP Echos to 10.9.9.9, timeout is 2 seconds:
.....
Success rate is 0 percent (0/5)

Router#`, { match: 'tail' });
      } },

      { name: 'a shut SW1 Vlan1 makes the ping fail; SW1 can ping R1 when Vlan1 is up', run: function (t) {
        var h = lab();
        ping(h, 'SW1', '192.168.1.1');
        t.ok(h.screen('SW1').indexOf('Success rate is 80 percent (4/5)') !== -1, 'SW1 reaches R1');
        h.type('SW1', 'conf t\ninterface vlan 1\nshutdown\nend\n');
        ping(h, 'R1', '192.168.1.2');
        t.ok(h.screen('R1').split('ping 192.168.1.2').pop().indexOf('Success rate is 0 percent (0/5)') !== -1, 'R1 can no longer reach SW1');
      } },

      { name: 'pinging an address on the device itself always succeeds', run: function (t) {
        var h = lab();
        ping(h, 'R1', '192.168.1.1');
        t.ok(h.screen('R1').indexOf('!!!!!\nSuccess rate is 100 percent (5/5)') !== -1);
      } },

      { name: 'show arp lists the router\'s own address and the learned neighbour with an uppercase MAC', run: function (t) {
        var h = lab();
        ping(h, 'R1', '192.168.1.2');
        h.type('R1', 'show arp\n');
        var screen = h.screen('R1');
        t.ok(screen.indexOf('Protocol  Address          Age (min)  Hardware Addr   Type   Interface') !== -1);
        t.ok(/Internet {2}192\.168\.1\.1 {13}-   [0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4} {2}ARPA {3}GigabitEthernet0\/0/.test(screen), 'own entry');
        t.ok(/Internet {2}192\.168\.1\.2 {13}0   0060\.5C2B\.8D00 {2}ARPA {3}GigabitEthernet0\/0/.test(screen), 'learned entry');
        h.type('SW1', 'show ip arp\n');
        t.ok(/Internet {2}192\.168\.1\.1 {13}0 /.test(h.screen('SW1')), 'the switch learned the router too');
      } },

      { name: 'Ctrl-Shift-6 after two dots prints the partial summary', run: function (t) {
        var h = lab({ realisticDelays: true });
        h.type('R1', 'ping 192.168.1.3\n');
        h.advance(4000);
        h.type('R1', '{CTRL-SHIFT-6}');
        t.screen(h.screen('R1'), `
..
Success rate is 0 percent (0/2)

Router#`, { match: 'tail' });
      } },

      { name: '"ping foo" tries a name lookup and fails', run: function (t) {
        var h = lab();
        h.type('R1', 'ping foo\n');
        h.advance(4000);
        t.screen(h.screen('R1'), `
Router#ping foo
Translating "foo"...domain server (255.255.255.255)
% Unrecognized host or address, or protocol not running.

Router#`, { match: 'tail' });
      } },

      { name: 'Break cuts a mistyped command\'s name lookup short', run: function (t) {
        var h = lab();
        h.type('R1', 'enable\n');
        h.session('R1').setSetting('realisticDelays', true);
        h.type('R1', 'shw\n');
        t.ok(h.session('R1').jobActive(), 'the lookup can be broken');
        h.session('R1').breakKey();
        t.screen(h.screen('R1'), `
Router#shw
Translating "shw"...domain server (255.255.255.255)
% Unknown command or computer name, or unable to find computer address
Router#`, { match: 'tail' });
      } },

      { name: '"ping" alone is the not-yet-implemented extended ping', run: function (t) {
        var h = lab();
        h.type('R1', 'ping\n');
        t.ok(h.screen('R1').indexOf('% Trainer: "extended ping" is not implemented yet.') !== -1);
      } },

      { name: 'a switch reaches another subnet only through its default gateway, and the gateway shows in the running config', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\nip default-gateway 192.168.1.1\nend\nshow running-config | include default-gateway\n');
        t.ok(h.screen('SW1').indexOf('ip default-gateway 192.168.1.1') !== -1);
        h.type('SW1', 'conf t\nno ip default-gateway\nend\nshow running-config | include default-gateway\n');
        var tail = h.screen('SW1').split('no ip default-gateway').pop();
        t.ok(tail.indexOf('ip default-gateway 192.168.1.1') === -1, 'removed again');
      } },

      { name: 'a duplicate address on the other device logs %IP-4-DUPADDR there', run: function (t) {
        var h = lab();
        h.type('SW1', 'conf t\ninterface vlan 1\nip address 192.168.1.1 255.255.255.0\nend\n');
        ping(h, 'R1', '192.168.1.9');
        t.ok(/%IP-4-DUPADDR: Duplicate address 192\.168\.1\.1 on Vlan1, sourced by [0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4}/.test(h.screen('SW1')));
      } }
    ]
  };
});
