// tests/transcripts/phase4/dhcp.test.js — DHCP server pools, client ports, relay and the show commands. [P4-11]
CT.define('tests/transcripts/phase4/dhcp.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  var POOL = 'ip dhcp excluded-address 10.1.1.1 10.1.1.10\nip dhcp pool LAN\nnetwork 10.1.1.0 255.255.255.0\ndefault-router 10.1.1.1\ndns-server 8.8.8.8\ndomain-name lab.local\nlease 2';

  // R1 (client, g0/1) - R2 (server, g0/0 10.1.1.1/24); R2 g0/1 - R3 g0/1 on 10.0.23.0/30 for the relay tests.
  function lab() {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    return h;
  }

  function direct() {
    var h = lab();
    config(h, 'R2', 'interface g0/0\nip address 10.1.1.1 255.255.255.0\nno shutdown\n' + POOL);
    config(h, 'R1', 'interface g0/1\nip address dhcp\nno shutdown');
    h.advance(5000);
    return h;
  }

  return {
    suite: 'phase4-dhcp',
    env: 'any',
    cases: [
      { name: 'a client port gets the first free address after a few seconds, and a default route', run: function (t) {
        var h = direct();
        var screen = h.screen('R1');
        t.ok(screen.indexOf('%DHCP-6-ADDRESS_ASSIGN: Interface GigabitEthernet0/1 assigned DHCP address 10.1.1.11, mask 255.255.255.0, hostname R1') !== -1, screen);
        var brief = last(h, 'R1', 'show ip interface brief');
        t.ok(/GigabitEthernet0\/1\s+10\.1\.1\.11\s+YES DHCP\s+up\s+up/.test(brief), brief);
        var route = last(h, 'R1', 'show ip route');
        t.ok(/S\*\s+0\.0\.0\.0\/0 \[254\/0\] via 10\.1\.1\.1/.test(route), route);
        h.type('R1', 'ping 10.1.1.1\n');
        h.advance(1000);
        t.ok(h.screen('R1').split('ping 10.1.1.1').pop().indexOf('!!!!') !== -1);
      } },

      { name: 'the address is not there at once: the exchange takes a moment', run: function (t) {
        var h = lab();
        config(h, 'R2', 'interface g0/0\nip address 10.1.1.1 255.255.255.0\nno shutdown\n' + POOL);
        config(h, 'R1', 'interface g0/1\nip address dhcp\nno shutdown');
        t.ok(/GigabitEthernet0\/1\s+unassigned\s+YES DHCP/.test(last(h, 'R1', 'show ip interface brief')));
        h.advance(5000);
        t.ok(/GigabitEthernet0\/1\s+10\.1\.1\.11\s/.test(last(h, 'R1', 'show ip interface brief')));
      } },

      { name: 'show ip dhcp binding and pool describe the lease', run: function (t) {
        var h = direct();
        var bind = last(h, 'R2', 'show ip dhcp binding');
        t.ok(bind.indexOf('Bindings from all pools not associated with VRF:\nIP address          Client-ID/              Lease expiration        Type\n') !== -1, bind);
        t.ok(/10\.1\.1\.11\s+00[0-9a-f.]+\s+Mar 03 1993 \d\d:\d\d [AP]M\s+Automatic/.test(bind), bind);
        var pool = last(h, 'R2', 'show ip dhcp pool');
        t.ok(pool.indexOf('Pool LAN :\n Utilization mark (high/low)    : 100 / 0\n') !== -1, pool);
        t.ok(pool.indexOf(' Total addresses                : 254\n Leased addresses               : 1\n') !== -1, pool);
        t.ok(/10\.1\.1\.12\s+10\.1\.1\.1\s+- 10\.1\.1\.254\s+1/.test(pool), pool);
      } },

      { name: 'the server settings render in the running config and survive a reload', run: function (t) {
        var h = direct();
        var run = last(h, 'R2', 'show running-config');
        t.ok(run.indexOf('ip dhcp excluded-address 10.1.1.1 10.1.1.10\n!\nip dhcp pool LAN\n network 10.1.1.0 255.255.255.0\n domain-name lab.local\n dns-server 8.8.8.8\n default-router 10.1.1.1\n lease 2\n!\n') !== -1, run);
        t.ok(last(h, 'R1', 'show running-config').indexOf(' ip address dhcp\n') !== -1);
        h.type('R2', 'write memory\nreload\n\n');
        h.advance(20000);
        t.equal(h.device('R2').running.dhcp.pools[0].network, '10.1.1.0');
        t.equal(h.device('R2').running.dhcp.excluded.length, 1);
      } },

      { name: 'removing the pool takes the address away from the client', run: function (t) {
        var h = direct();
        config(h, 'R2', 'no ip dhcp pool LAN');
        t.ok(/GigabitEthernet0\/1\s+unassigned\s+YES DHCP/.test(last(h, 'R1', 'show ip interface brief')));
        t.equal(h.device('R1').running.interfaces['GigabitEthernet0/1'].dhcp.client, true);
      } },

      { name: 'no ip address dhcp and a manual address both stop the client', run: function (t) {
        var h = direct();
        config(h, 'R1', 'interface g0/1\nno ip address dhcp');
        t.ok(/GigabitEthernet0\/1\s+unassigned\s+YES unset/.test(last(h, 'R1', 'show ip interface brief')));
        config(h, 'R1', 'interface g0/1\nip address dhcp');
        h.advance(5000);
        config(h, 'R1', 'interface g0/1\nip address 10.9.9.1 255.255.255.0');
        t.ok(/GigabitEthernet0\/1\s+10\.9\.9\.1\s+YES manual/.test(last(h, 'R1', 'show ip interface brief')));
      } },

      { name: 'a relay forwards the request to a server on another network', run: function (t) {
        var h = lab();
        config(h, 'R2', 'interface g0/0\nip address 10.1.1.1 255.255.255.0\nno shutdown\nip helper-address 10.0.23.2\ninterface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown');
        config(h, 'R3', 'interface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\nip route 10.1.1.0 255.255.255.0 10.0.23.1\n' + POOL);
        config(h, 'R1', 'interface g0/1\nip address dhcp\nno shutdown');
        h.advance(5000);
        t.ok(/GigabitEthernet0\/1\s+10\.1\.1\.11\s+YES DHCP/.test(last(h, 'R1', 'show ip interface brief')), h.screen('R1'));
        t.ok(last(h, 'R3', 'show ip dhcp binding').indexOf('10.1.1.11') !== -1);
        t.ok(last(h, 'R2', 'show running-config').indexOf(' ip helper-address 10.0.23.2\n') !== -1);
      } },

      { name: 'a relay whose server cannot be reached leaves the client without an address', run: function (t) {
        var h = lab();
        config(h, 'R2', 'interface g0/0\nip address 10.1.1.1 255.255.255.0\nno shutdown\nip helper-address 10.0.23.2\ninterface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown');
        config(h, 'R3', 'interface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\n' + POOL);
        config(h, 'R1', 'interface g0/1\nip address dhcp\nno shutdown');
        h.advance(5000);
        // R3 answers the relay but has no route back to the client network, so the reply never arrives
        t.ok(/GigabitEthernet0\/1\s+unassigned\s+YES DHCP/.test(last(h, 'R1', 'show ip interface brief')));
      } },

      { name: 'bad DHCP commands are refused', run: function (t) {
        var h = lab();
        h.type('R2', 'conf t\nip dhcp excluded-address 10.1.1.9 10.1.1.2\n');
        t.ok(h.screen('R2').indexOf('%Start address must be less than end address') !== -1, h.screen('R2'));
        h.type('R2', 'ip dhcp pool X\nnetwork 10.1.1.0 255.0.255.0\n');
        t.ok(h.screen('R2').indexOf('Bad mask') !== -1, h.screen('R2'));
        h.type('R2', 'network 10.1.1.0 /24\ndefault-router 10.1.1.1\nend\n');
        t.equal(h.device('R2').running.dhcp.pools[0].mask, '255.255.255.0');
      } }
    ]
  };
});
