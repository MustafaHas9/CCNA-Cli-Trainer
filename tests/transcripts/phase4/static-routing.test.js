// tests/transcripts/phase4/static-routing.test.js — "ip route", "show ip route" and routed ping. [P4-01]
CT.define('tests/transcripts/phase4/static-routing.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  // SW1 192.168.1.2 — 192.168.1.1 R1 10.0.0.1 — 10.0.0.2 R2
  function lab() {
    var h = harness.create({ preset: 'r1-r2-sw1' });
    h.open('R1');
    h.open('R2');
    h.open('SW1');
    h.type('R1', 'enable\nterminal length 0\nconf t\nint g0/0\nip address 192.168.1.1 255.255.255.0\nno shut\nint g0/1\nip address 10.0.0.1 255.255.255.252\nno shut\nend\n');
    h.type('R2', 'enable\nterminal length 0\nconf t\nint g0/0\nip address 10.0.0.2 255.255.255.252\nno shut\nend\n');
    h.type('SW1', 'enable\nterminal length 0\nconf t\ninterface vlan 1\nip address 192.168.1.2 255.255.255.0\nno shut\nexit\nip default-gateway 192.168.1.1\nend\n');
    h.advance(2000);
    return h;
  }

  // The output of the last command only.
  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  return {
    suite: 'phase4-static-routing',
    env: 'any',
    cases: [
      { name: 'show ip route lists connected and local routes under their classful network', run: function (t) {
        var out = last(lab(), 'R1', 'show ip route');
        t.ok(out.indexOf('Gateway of last resort is not set') !== -1, out);
        t.ok(out.indexOf('      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks\nC        10.0.0.0/30 is directly connected, GigabitEthernet0/1\nL        10.0.0.1/32 is directly connected, GigabitEthernet0/1\n') !== -1, out);
        t.ok(out.indexOf('L        192.168.1.1/32 is directly connected, GigabitEthernet0/0') !== -1, out);
      } },

      { name: 'without a return route the ping fails; adding it makes SW1 reach R2', run: function (t) {
        var h = lab();
        t.ok(last(h, 'SW1', 'ping 10.0.0.2').indexOf('(0/5)') !== -1, 'R2 cannot answer yet');
        config(h, 'R2', 'ip route 192.168.1.0 255.255.255.0 10.0.0.1');
        h.type('SW1', 'ping 10.0.0.2\n');
        h.advance(1000);
        t.ok(h.screen('SW1').indexOf('.!!!!') !== -1 || h.screen('SW1').indexOf('!!!!!') !== -1, h.screen('SW1'));
        h.type('SW1', 'ping 10.0.0.2\n');
        h.advance(1000);
        t.ok(h.screen('SW1').split('ping 10.0.0.2').pop().indexOf('!!!!!') !== -1, h.screen('SW1'));
      } },

      { name: 'a static route shows as S with [distance/0] and lands in the running config', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2');
        var out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('S     172.16.0.0/16 [1/0] via 10.0.0.2\n') !== -1, out);
        out = last(h, 'R1', 'show running-config');
        t.ok(out.indexOf('ip route 172.16.0.0 255.255.0.0 10.0.0.2\n') !== -1, out);
      } },

      { name: 'a default route sets the gateway of last resort and is marked S*', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2');
        var out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('Gateway of last resort is 10.0.0.2 to network 0.0.0.0') !== -1, out);
        t.ok(out.indexOf('S*    0.0.0.0/0 [1/0] via 10.0.0.2') !== -1, out);
      } },

      { name: 'a router with no route answers U.U.U', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2');
        config(h, 'R2', 'ip route 192.168.1.0 255.255.255.0 10.0.0.1');
        var out = last(h, 'SW1', 'ping 172.16.5.5');
        t.ok(out.indexOf('U.U.U') !== -1, out);
      } },

      { name: 'a floating static appears only when the preferred route goes away', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2\nip route 172.16.0.0 255.255.0.0 192.168.1.2 5');
        var out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('[1/0] via 10.0.0.2') !== -1 && out.indexOf('[5/0]') === -1, out);
        config(h, 'R1', 'int g0/1\nshutdown');
        out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('S     172.16.0.0/16 [5/0] via 192.168.1.2') !== -1, out);
      } },

      { name: 'an exit-interface route leaves the table when the port goes down', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 g0/1');
        var out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('S     172.16.0.0/16 is directly connected, GigabitEthernet0/1') !== -1, out);
        config(h, 'R1', 'int g0/1\nshutdown');
        out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('172.16.0.0') === -1, out);
      } },

      { name: 'bad routes are refused and "no ip route" removes one', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\n');
        h.type('R1', 'ip route 172.16.0.1 255.255.0.0 10.0.0.2\n');
        t.ok(h.screen('R1').indexOf('%Inconsistent address and mask') !== -1);
        h.type('R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.1\n');
        t.ok(h.screen('R1').indexOf("(it's this router)") !== -1);
        h.type('R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2\nno ip route 172.16.0.0 255.255.0.0\n');
        t.equal(h.device('R1').running.ip.routes.length, 0);
        h.type('R1', 'no ip route 172.16.0.0 255.255.0.0\n');
        t.ok(h.screen('R1').indexOf('%No matching route to delete') !== -1);
      } },

      { name: 'saved routes come back after a reload', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2 7');
        h.type('R1', 'write memory\nreload\n\n');
        h.advance(10000);
        t.equal(h.device('R1').running.ip.routes.length, 1);
        t.equal(h.device('R1').running.ip.routes[0].ad, 7);
      } },

      { name: 'a switch keeps its default gateway across save and reload', run: function (t) {
        var h = lab();
        h.type('SW1', 'write memory\nreload\n\n');
        h.advance(10000);
        t.equal(h.device('SW1').running.ip.defaultGateway, '192.168.1.1');
      } },

      { name: 'a global "ip" command typed in interface mode is run, not swallowed', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\nint g0/0\nip route 172.16.0.0 255.255.0.0 10.0.0.2\n');
        t.equal(h.device('R1').running.ip.routes.length, 1);
        t.ok(h.screen('R1').split('10.0.0.2').pop().indexOf('Router(config)#') !== -1, h.screen('R1'));
      } },

      { name: 'a second equal-cost path is listed under the first', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2\nip route 172.16.0.0 255.255.0.0 192.168.1.2');
        var out = last(h, 'R1', 'show ip route');
        t.ok(out.indexOf('S     172.16.0.0/16 [1/0] via 10.0.0.2\n                    [1/0] via 192.168.1.2\n') !== -1, out);
      } },

      { name: 'traceroute lists each hop and ends at the destination', run: function (t) {
        var h = lab();
        config(h, 'R2', 'ip route 192.168.1.0 255.255.255.0 10.0.0.1');
        var out = last(h, 'SW1', 'traceroute 10.0.0.2');
        t.ok(out.indexOf('  1 192.168.1.1 0 msec 0 msec 0 msec\n  2 10.0.0.2 1 msec *  0 msec\n') !== -1, out);
      } },

      { name: 'traceroute shows !H from a router with no route, and stars without a return route', run: function (t) {
        var h = lab();
        config(h, 'R1', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2');
        config(h, 'R2', 'ip route 192.168.1.0 255.255.255.0 10.0.0.1');
        var out = last(h, 'SW1', 'traceroute 172.16.5.5');
        t.ok(out.indexOf('  2 10.0.0.2 0 msec 0 msec 0 msec\n  3 10.0.0.2 !H  *  !H \n') !== -1, out);
        config(h, 'R2', 'no ip route 192.168.1.0 255.255.255.0');
        out = last(h, 'SW1', 'traceroute 10.0.0.2');
        t.ok(out.indexOf('  2  *  *  * \n') !== -1 && out.indexOf(' 30  *  *  * ') !== -1, out);
      } },

      { name: 'the switch has no "show ip route"', run: function (t) {
        var h = lab();
        var out = last(h, 'SW1', 'show ip route');
        t.ok(out.indexOf('is not implemented yet') !== -1 && out.indexOf('Codes:') === -1, out);
      } }
    ]
  };
});
