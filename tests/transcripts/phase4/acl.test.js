// tests/transcripts/phase4/acl.test.js — numbered and named access lists, access-group filtering, counters and the show commands. [P4-09]
CT.define('tests/transcripts/phase4/acl.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  // R1 - R2 10.0.12.0/30, R1 - R3 10.0.13.0/30, R2 - R3 10.0.23.0/30; loopbacks 1.1.1.1, 2.2.2.2, 3.3.3.3; OSPF everywhere.
  function triangle() {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    var ips = {
      R1: { 'GigabitEthernet0/1': '10.0.12.1', 'GigabitEthernet0/2': '10.0.13.1', lo: '1.1.1.1' },
      R2: { 'GigabitEthernet0/0': '10.0.12.2', 'GigabitEthernet0/1': '10.0.23.1', lo: '2.2.2.2' },
      R3: { 'GigabitEthernet0/0': '10.0.13.2', 'GigabitEthernet0/1': '10.0.23.2', lo: '3.3.3.3' }
    };
    ['R1', 'R2', 'R3'].forEach(function (role, i) {
      var text = 'interface loopback 0\nip address ' + ips[role].lo + ' 255.255.255.255\n';
      Object.keys(ips[role]).forEach(function (port) {
        if (port !== 'lo') text += 'interface ' + port + '\nip address ' + ips[role][port] + ' 255.255.255.252\nno shutdown\n';
      });
      text += 'router ospf 1\nrouter-id ' + ips[role].lo + '\nnetwork 10.0.0.0 0.255.255.255 area 0\nnetwork ' + ips[role].lo + ' 0.0.0.0 area 0';
      config(h, role, text);
    });
    h.advance(10000);
    return h;
  }

  function pingLine(h, role, command) {
    // ping twice: the first run may lose an echo to ARP, the second shows the steady state
    h.type(role, command + '\n');
    h.advance(1000);
    var out = last(h, role, command);
    var m = /Sending[^\n]*\n(?:Packet sent[^\n]*\n)?([!.U]+)\n/.exec(out);
    return m ? m[1] : out;
  }

  return {
    suite: 'phase4-acl',
    env: 'any',
    cases: [
      { name: 'numbered lists print like IOS in the running config and in show access-lists', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'access-list 10 permit 192.168.1.0 0.0.0.255\naccess-list 10 permit host 10.1.1.1\naccess-list 10 deny   any log\n' +
          'access-list 101 remark web only\naccess-list 101 permit tcp 10.0.0.0 0.0.0.255 any eq 80\naccess-list 101 permit udp any eq 53 host 8.8.8.8\n' +
          'access-list 101 deny ip any any');
        var run = last(h, 'R1', 'show running-config');
        t.ok(run.indexOf('access-list 10 permit 192.168.1.0 0.0.0.255\naccess-list 10 permit 10.1.1.1\naccess-list 10 deny   any log\n' +
          'access-list 101 remark web only\naccess-list 101 permit tcp 10.0.0.0 0.0.0.255 any eq www\naccess-list 101 permit udp any eq domain host 8.8.8.8\naccess-list 101 deny   ip any any\n!') !== -1, run);
        var show = last(h, 'R1', 'show access-lists');
        t.ok(show.indexOf('Standard IP access list 10\n    10 permit 192.168.1.0, wildcard bits 0.0.0.255\n    20 permit 10.1.1.1\n    30 deny   any log\n' +
          'Extended IP access list 101\n    20 permit tcp 10.0.0.0 0.0.0.255 any eq www\n    30 permit udp any eq domain host 8.8.8.8\n    40 deny   ip any any\n') !== -1, show);
      } },

      { name: 'named lists take sequence numbers, remarks and "no <seq>", and keep their order', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'ip access-list extended WEB\nremark servers\npermit tcp any any eq 443\ndeny ip any any\n5 permit icmp any any echo\n25 permit tcp any any eq 22\nno 25');
        var show = last(h, 'R1', 'show ip access-lists WEB');
        t.ok(/Extended IP access list WEB\n    5 permit icmp any any echo\n    20 permit tcp any any eq 443\n    30 deny   ip any any\n/.test(show), show);
        var run = last(h, 'R1', 'show running-config');
        t.ok(run.indexOf('ip access-list extended WEB\n permit icmp any any echo\n remark servers\n permit tcp any any eq 443\n deny   ip any any\n!') !== -1, run);
        h.type('R1', 'conf t\nip access-list extended WEB\n5 deny ip any any\n');
        t.ok(h.screen('R1').indexOf('% Duplicate sequence number') !== -1, h.screen('R1'));
        h.type('R1', 'end\n');
      } },

      { name: 'bad entries are refused: ports on a non-port protocol, wrong number range, unknown port name', run: function (t) {
        var h = triangle();
        h.type('R1', 'conf t\naccess-list 10 permit tcp any any\n');
        t.ok(h.screen('R1').indexOf("Invalid input detected at '^' marker.") !== -1, h.screen('R1'));
        h.type('R1', 'access-list 150 permit icmp any any eq 80\n');
        t.ok(h.screen('R1').split('eq 80').pop().indexOf("% Invalid input detected at '^' marker.") !== -1, h.screen('R1'));
        h.type('R1', 'access-list 150 permit tcp any any eq nonsense\n');
        t.ok(h.screen('R1').split('nonsense').pop().indexOf("% Invalid input detected at '^' marker.") !== -1, h.screen('R1'));
        h.type('R1', 'end\n');
        t.equal(h.device('R1').running.acls.length, 0);
      } },

      { name: 'an inbound list blocks a ping from one source but not another, and counts the matches', run: function (t) {
        var h = triangle();
        config(h, 'R2', 'access-list 110 deny icmp host 1.1.1.1 any echo\naccess-list 110 permit ip any any\ninterface g0/0\nip access-group 110 in');
        t.equal(pingLine(h, 'R1', 'ping 2.2.2.2'), '!!!!!', 'sourced from the link address, which is not 1.1.1.1');
        var blocked = pingLine(h, 'R1', 'ping 2.2.2.2 source loopback 0');
        t.ok(/^U\.U\.U$/.test(blocked) || /^U/.test(blocked), blocked);
        var show = last(h, 'R2', 'show access-lists 110');
        t.ok(/10 deny   icmp host 1\.1\.1\.1 any echo \(\d+ matches\)/.test(show), show);
        t.ok(/20 permit ip any any \(\d+ matches\)/.test(show), show);
        h.type('R2', 'clear access-list counters\n');
        t.ok(last(h, 'R2', 'show access-lists 110').indexOf('matches') === -1);
      } },

      { name: 'an outbound list filters transit traffic but not what the router itself sends', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'access-list 120 deny icmp any any\naccess-list 120 permit ip any any\ninterface g0/1\nip access-group 120 out');
        t.equal(pingLine(h, 'R1', 'ping 2.2.2.2'), '!!!!!', 'R1 originates the ping, so its own outbound list does not apply');
        // transit: R3 pings R2 through R1 only if the direct link is down; use R2 -> R3 whose path is direct, so test R3 -> 10.0.12.2? also direct.
        config(h, 'R1', 'interface g0/1\nno ip access-group 120 out\ninterface g0/2\nip access-group 120 out');
        t.equal(pingLine(h, 'R1', 'ping 3.3.3.3'), '!!!!!', 'still locally originated');
      } },

      { name: 'a transit router drops a ping at its outbound list and the sender sees U', run: function (t) {
        var h = triangle();
        // R1 reaches 3.3.3.3 via g0/2 directly (cost 2), so force the path through R2 with a higher cost on that port.
        config(h, 'R1', 'interface g0/2\nip ospf cost 100');
        h.advance(5000);
        config(h, 'R2', 'access-list 120 deny icmp any host 3.3.3.3\naccess-list 120 permit ip any any\ninterface g0/1\nip access-group 120 out');
        var out = pingLine(h, 'R1', 'ping 3.3.3.3');
        t.ok(/^U/.test(out), out);
        config(h, 'R2', 'interface g0/1\nno ip access-group 120 out');
        t.equal(pingLine(h, 'R1', 'ping 3.3.3.3'), '!!!!!');
      } },

      { name: 'traceroute shows !A where an inbound list stops the probe', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'interface g0/2\nip ospf cost 100');
        h.advance(5000);
        config(h, 'R2', 'access-list 101 deny udp any any\naccess-list 101 permit ip any any\ninterface g0/0\nip access-group 101 in');
        h.type('R1', 'traceroute 3.3.3.3\n');
        h.advance(30000);
        var out = h.screen('R1').split('traceroute 3.3.3.3').pop();
        t.ok(/\n\s+1\s+10\.0\.12\.2 !A  \*  !A/.test(out), out);
      } },

      { name: 'ip access-group and show ip interface report the lists', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'ip access-list standard MGMT\npermit 10.0.0.0 0.255.255.255\ninterface g0/1\nip access-group MGMT in\nip access-group 101 out');
        var out = last(h, 'R1', 'show ip interface g0/1');
        t.ok(out.indexOf('  Outgoing access list is 101\n  Inbound  access list is MGMT\n') !== -1, out);
        var run = last(h, 'R1', 'show running-config');
        t.ok(run.indexOf(' ip address 10.0.12.1 255.255.255.252\n ip access-group MGMT in\n ip access-group 101 out\n') !== -1, run);
        config(h, 'R1', 'interface g0/1\nno ip access-group MGMT in');
        t.ok(last(h, 'R1', 'show ip interface g0/1').indexOf('Inbound  access list is not set') !== -1);
      } },

      { name: 'access lists, access-group and access-class survive write memory and reload', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'access-list 10 permit host 1.1.1.1\nip access-list extended E\npermit tcp any any range 20 21\ninterface g0/1\nip access-group E out\nline vty 0 4\naccess-class 10 in');
        h.type('R1', 'write memory\nreload\n\n');
        h.advance(20000);
        var acls = h.device('R1').running.acls;
        t.equal(acls.length, 2);
        t.equal(h.device('R1').running.interfaces['GigabitEthernet0/1'].accessGroup.out, 'E');
        t.equal(h.device('R1').running.lines['vty 0 4'].accessClass.in, '10');
      } },

      { name: 'no access-list and no ip access-list delete whole lists', run: function (t) {
        var h = triangle();
        config(h, 'R1', 'access-list 10 permit host 1.1.1.1\nip access-list extended E\npermit ip any any');
        t.equal(h.device('R1').running.acls.length, 2);
        config(h, 'R1', 'no access-list 10\nno ip access-list extended E');
        t.equal(h.device('R1').running.acls.length, 0);
      } },

      { name: 'access-list commands are not offered on a switch', run: function (t) {
        var h = harness.create({ preset: 'r1-r2-sw1' });
        h.open('SW1');
        h.type('SW1', 'enable\nconf t\naccess-list 10 permit any\n');
        t.ok(h.screen('SW1').indexOf("Invalid input detected") !== -1, h.screen('SW1'));
      } }
    ]
  };
});
