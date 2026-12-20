// tests/unit/engine-windows-shell.test.js — the Command Prompt on a lab PC: ping replies, loss, arp and ipconfig. [P1-08]
CT.define('tests/unit/engine-windows-shell.test', ['tests/lib/harness', 'app/challenge-env', 'app/lab-catalog'], function (harness, challengeEnv, catalog) {
  'use strict';

  var env = challengeEnv.collect();

  function open(id) {
    var lab = catalog.collect().filter(function (l) { return l.id === id; })[0];
    var h = harness.create({ lab: catalog.instantiate(lab, env).lab });
    lab.devices.forEach(function (d) { h.open(d.name, 'user-exec'); });
    h.advance(60000);
    return h;
  }

  function run(h, role, line) {
    h.type(role, line + '\n');
    h.advance(20000);
    var screen = h.screen(role);
    return screen.slice(screen.lastIndexOf('C:\\>' + line));
  }

  return {
    suite: 'windows-shell',
    env: 'any',
    cases: [
      { name: 'a PC opens a Command Prompt that rejects IOS commands', run: function (t) {
        var h = open('mac-arp');
        t.ok(h.screen('PC1').indexOf('Command Prompt') !== -1, 'banner');
        t.ok(run(h, 'PC1', 'enable').indexOf("'enable' is not recognized") !== -1, 'not IOS');
      } },
      { name: 'a reachable ping replies four times and fills the ARP cache', run: function (t) {
        var h = open('mac-arp');
        var out = run(h, 'PC1', 'ping 10.0.0.12');
        t.equal(out.split('Reply from 10.0.0.12: bytes=32').length - 1, 4);
        t.ok(out.indexOf('TTL=128') !== -1, 'host TTL');
        t.ok(out.indexOf('Lost = 0 (0% loss)') !== -1, 'no loss');
        t.ok(run(h, 'PC1', 'arp -a').indexOf('10.0.0.12') !== -1, 'learned');
      } },
      { name: 'an unused local address is reported unreachable by the PC itself', run: function (t) {
        var h = open('mac-arp');
        t.ok(run(h, 'PC1', 'ping 10.0.0.99').indexOf('Reply from 10.0.0.11: Destination host unreachable.') !== -1, 'own address');
      } },
      { name: 'a ping across a broken path times out', run: function (t) {
        var h = open('vlan-troubleshoot');
        var out = run(h, 'PC1', 'ping 10.0.10.13');
        t.ok(/Lost = 4 \(100% loss\)|Destination host unreachable/.test(out), out);
      } },
      { name: 'replies arrive over time and Ctrl+C stops a continuous ping', run: function (t) {
        var h = open('mac-arp');
        h.type('PC1', 'ping 10.0.0.12 -t\n');
        h.advance(100);
        t.equal(h.screen('PC1').split('Reply from').length - 1, 0, 'nothing instantly');
        h.advance(2000);
        t.ok(h.screen('PC1').split('Reply from').length - 1 >= 2, 'some after two seconds');
        h.session('PC1').controlC();
        t.ok(h.screen('PC1').indexOf('Ping statistics') !== -1, 'statistics on stop');
      } },
      { name: 'ipconfig /renew gets an address once the server and relay are set up', run: function (t) {
        var h = open('dhcp-ntp');
        t.ok(run(h, 'PC1', 'ipconfig /renew').indexOf('unable to contact your DHCP server') !== -1, 'no server yet');
        h.type('R1', 'enable\nconf t\nip dhcp pool LAN\nnetwork 192.168.2.0 255.255.255.0\ndefault-router 192.168.2.1\nend\n');
        h.type('R2', 'enable\nconf t\ninterface g0/1\nip helper-address 10.0.12.1\nend\n');
        h.advance(20000);
        var out = run(h, 'PC1', 'ipconfig /renew');
        t.ok(/IPv4 Address[ .]*: 192\.168\.2\./.test(out), out);
        t.ok(/Default Gateway[ .]*: 192\.168\.2\.1/.test(out), 'gateway');
      } }
    ]
  };
});
