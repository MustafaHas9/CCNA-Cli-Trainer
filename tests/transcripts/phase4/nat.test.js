// tests/transcripts/phase4/nat.test.js — inside source NAT: static, pool, overload, translation table and statistics. [P4-10]
CT.define('tests/transcripts/phase4/nat.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1 (inside, 10.1.1.1 on a loopback) - R2 (the NAT router) - R3 (the "Internet", 8.8.8.8). R1 - R3 stays shut.
  function lab(natLines) {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    config(h, 'R1', 'interface loopback 0\nip address 10.1.1.1 255.255.255.255\ninterface g0/1\nip address 10.0.12.1 255.255.255.252\nno shutdown\nip route 0.0.0.0 0.0.0.0 10.0.12.2');
    config(h, 'R2', 'interface g0/0\nip address 10.0.12.2 255.255.255.252\nno shutdown\nip nat inside\ninterface g0/1\nip address 203.0.113.1 255.255.255.248\nno shutdown\nip nat outside\n' +
      'ip route 10.1.1.1 255.255.255.255 10.0.12.1\nip route 10.0.12.0 255.255.255.252 10.0.12.1\nip route 8.8.8.8 255.255.255.255 203.0.113.2' + (natLines ? '\n' + natLines : ''));
    config(h, 'R3', 'interface loopback 0\nip address 8.8.8.8 255.255.255.255\ninterface g0/1\nip address 203.0.113.2 255.255.255.248\nno shutdown');
    h.advance(3000);
    return h;
  }

  function ping(h, command) {
    var out = last(h, 'R1', command);
    var m = /([!.U]{5})\n/.exec(out);
    // the first echo of a ping waits for ARP and is lost, as on a real router
    return m ? (m[1] === '.!!!!' ? '!!!!!' : m[1]) : out;
  }

  var ACL = 'access-list 1 permit 10.0.0.0 0.255.255.255';

  return {
    suite: 'phase4-nat',
    env: 'any',
    cases: [
      { name: 'without NAT the private source cannot be answered by the outside', run: function (t) {
        var h = lab();
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '.....');
        t.equal(ping(h, 'ping 10.0.12.2'), '!!!!!', 'the NAT router itself is reachable');
      } },

      { name: 'overload on the outside interface translates the source and fills the table', run: function (t) {
        var h = lab(ACL + '\nip nat inside source list 1 interface g0/1 overload');
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '!!!!!');
        var out = last(h, 'R2', 'show ip nat translations');
        t.ok(out.indexOf('Pro Inside global      Inside local       Outside local      Outside global\nicmp 203.0.113.1:1     10.1.1.1:1         8.8.8.8:1          8.8.8.8:1\n') !== -1, out);
        t.equal(ping(h, 'ping 8.8.8.8'), '!!!!!', 'the link address is also translated');
        var again = last(h, 'R2', 'show ip nat translations');
        t.ok(/icmp 203\.0\.113\.1:2\s+10\.0\.12\.1:2\s+8\.8\.8\.8:2\s+8\.8\.8\.8:2/.test(again), again);
      } },

      { name: 'a static mapping works in both directions and is listed without traffic', run: function (t) {
        var h = lab('ip nat inside source static 10.1.1.1 203.0.113.4');
        var before = last(h, 'R2', 'show ip nat translations');
        t.ok(before.indexOf('--- 203.0.113.4        10.1.1.1           ---                ---\n') !== -1, before);
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '!!!!!');
        h.type('R3', 'ping 203.0.113.4\n');
        h.advance(1000);
        t.ok(h.screen('R3').split('ping 203.0.113.4').pop().indexOf('!!!!') !== -1, 'the outside reaches the inside local host through its global address');
        t.ok(/icmp 203\.0\.113\.4:1\s+10\.1\.1\.1:1/.test(last(h, 'R2', 'show ip nat translations')));
      } },

      { name: 'a pool hands out one address per inside host', run: function (t) {
        var h = lab('ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248\n' + ACL + '\nip nat inside source list 1 pool PUBLIC');
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '!!!!!');
        t.equal(ping(h, 'ping 8.8.8.8'), '!!!!!');
        var out = last(h, 'R2', 'show ip nat translations');
        t.ok(/--- 203\.0\.113\.3\s+10\.1\.1\.1\s+---\s+---/.test(out), out);
        t.ok(/--- 203\.0\.113\.4\s+10\.0\.12\.1\s+---\s+---/.test(out), out);
        t.ok(/icmp 203\.0\.113\.3:1\s+10\.1\.1\.1:1\s+8\.8\.8\.8:1/.test(out), out);
      } },

      { name: 'an exhausted pool drops the packet', run: function (t) {
        var h = lab('ip nat pool ONE 203.0.113.3 203.0.113.3 netmask 255.255.255.248\n' + ACL + '\nip nat inside source list 1 pool ONE');
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '!!!!!');
        t.equal(ping(h, 'ping 8.8.8.8'), '.....', 'the second host finds the pool empty');
      } },

      { name: 'an address the access list does not permit is not translated', run: function (t) {
        var h = lab('access-list 1 permit 192.168.0.0 0.0.255.255\nip nat inside source list 1 interface g0/1 overload');
        t.equal(ping(h, 'ping 8.8.8.8 source loopback 0'), '.....');
      } },

      { name: 'show ip nat statistics lists the interfaces, hits, misses and dynamic mappings', run: function (t) {
        var h = lab(ACL + '\nip nat inside source list 1 interface g0/1 overload');
        ping(h, 'ping 8.8.8.8 source loopback 0');
        var out = last(h, 'R2', 'show ip nat statistics');
        t.ok(out.indexOf('Total active translations: 1 (0 static, 1 dynamic; 1 extended)\n') !== -1, out);
        t.ok(out.indexOf('Outside interfaces:\n  GigabitEthernet0/1\nInside interfaces: \n  GigabitEthernet0/0\nHits: 9  Misses: 1\n') !== -1, out);
        t.ok(out.indexOf('-- Inside Source\n[Id: 1] access-list 1 interface GigabitEthernet0/1 refcount 1\n') !== -1, out);
        h.type('R2', 'clear ip nat translation *\n');
        t.ok(last(h, 'R2', 'show ip nat translations').indexOf('icmp') === -1);
      } },

      { name: 'the NAT configuration is in the running config and survives a reload', run: function (t) {
        var h = lab('ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248\n' + ACL + '\nip nat inside source list 1 pool PUBLIC overload\nip nat inside source static 10.1.1.9 203.0.113.6');
        var run = last(h, 'R2', 'show running-config');
        t.ok(run.indexOf(' ip nat inside\n') !== -1 && run.indexOf(' ip nat outside\n') !== -1, run);
        t.ok(run.indexOf('ip nat pool PUBLIC 203.0.113.3 203.0.113.5 netmask 255.255.255.248\nip nat inside source list 1 pool PUBLIC overload\nip nat inside source static 10.1.1.9 203.0.113.6\nip classless') !== -1, run);
        h.type('R2', 'write memory\nreload\n\n');
        h.advance(20000);
        t.equal(h.device('R2').running.nat.pools.length, 1);
        t.equal(h.device('R2').running.nat.static[0].global, '203.0.113.6');
        t.equal(h.device('R2').running.interfaces['GigabitEthernet0/0'].nat, 'inside');
      } },

      { name: 'bad NAT commands are refused', run: function (t) {
        var h = lab();
        h.type('R2', 'conf t\nip nat pool BAD 203.0.113.9 203.0.113.3 netmask 255.255.255.248\n');
        t.ok(h.screen('R2').indexOf('%End address less than start address') !== -1, h.screen('R2'));
        h.type('R2', 'end\n');
        t.equal(h.device('R2').running.nat.pools.length, 0);
      } }
    ]
  };
});
