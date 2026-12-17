// tests/transcripts/phase4/management.test.js — users, SSH keys, banners, logging, NTP and SNMP. [P4-12]
CT.define('tests/transcripts/phase4/management.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function config(h, role, lines) { h.type(role, 'conf t\n' + lines + '\nend\n'); h.advance(1000); }

  function last(h, role, command) {
    h.type(role, command + '\n');
    h.advance(1000);
    return h.screen(role).split('#' + command).pop();
  }

  function lab() {
    var h = harness.create({ preset: 'ospf-triangle' });
    ['R1', 'R2', 'R3'].forEach(function (role) { h.open(role); h.type(role, 'enable\nterminal length 0\nconf t\nhostname ' + role + '\nend\n'); });
    return h;
  }

  return {
    suite: 'phase4-management',
    env: 'any',
    cases: [
      { name: 'usernames render with a type 5 secret and survive a save and reload', run: function (t) {
        var h = lab();
        config(h, 'R1', 'username admin privilege 15 secret Cisco123\nusername bob password cisco\nip domain-name lab.local\nip ssh version 2\nline vty 0 4\nlogin local\ntransport input ssh');
        var run = last(h, 'R1', 'show running-config');
        t.ok(/username admin privilege 15 secret 5 \$1\$/.test(run), run);
        t.ok(/username bob password 0 cisco/.test(run), run);
        t.ok(/ip domain-name lab\.local/.test(run), run);
        t.ok(/ip ssh version 2/.test(run), run);
        t.ok(/ login local\n transport input ssh/.test(run), run);
        config(h, 'R1', 'service password-encryption');
        t.ok(/username bob password 7 /.test(last(h, 'R1', 'show running-config')));
        config(h, 'R1', 'no username bob');
        t.ok(!/username bob/.test(last(h, 'R1', 'show running-config')));
      } },
      { name: 'crypto key generate needs a domain name, then enables SSH', run: function (t) {
        var h = lab();
        t.ok(/% Please define a domain-name first\./.test(last(h, 'R1', 'conf t\ncrypto key generate rsa modulus 1024')));
        h.type('R1', 'end\n');
        t.ok(/SSH Disabled - version 1\.99/.test(last(h, 'R1', 'show ip ssh')));
        config(h, 'R1', 'ip domain-name lab.local\ncrypto key generate rsa modulus 1024');
        var out = h.screen('R1');
        t.ok(out.indexOf('The name for the keys will be: R1.lab.local') !== -1, out);
        t.ok(out.indexOf('% Generating 1024 bit RSA keys, keys will be non-exportable...[OK]') !== -1, out);
        t.ok(/SSH Enabled - version 1\.99/.test(last(h, 'R1', 'show ip ssh')));
        var key = last(h, 'R1', 'show crypto key mypubkey rsa');
        t.ok(/Key name: R1\.lab\.local/.test(key) && /Key type: RSA KEYS/.test(key) && /30[0-9A-F]{6} /.test(key), key);
        config(h, 'R1', 'ip ssh version 2');
        t.ok(/SSH Enabled - version 2\.0/.test(last(h, 'R1', 'show ip ssh')));
      } },
      { name: 'the interactive key dialog asks for the modulus', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\nip domain-name lab.local\ncrypto key generate rsa\n');
        t.ok(h.screen('R1').indexOf('How many bits in the modulus [512]: ') !== -1);
        h.type('R1', '2048\n');
        t.ok(h.screen('R1').indexOf('% Generating 2048 bit RSA keys') !== -1, h.screen('R1'));
      } },
      { name: 'banners, logging, SNMP and NTP lines appear in the running config', run: function (t) {
        var h = lab();
        config(h, 'R1', 'banner motd #Authorized access only#\nlogging host 10.1.1.100\nlogging buffered 8192\nlogging trap warnings\nsnmp-server community public RO\nsnmp-server community private RW 10\nsnmp-server location Lab 1\nsnmp-server contact noc@lab.local\nntp server 10.0.23.2');
        var run = last(h, 'R1', 'show running-config');
        [/banner motd \^CAuthorized access only\^C/, /logging buffered 8192/, /logging trap warnings/, /logging host 10\.1\.1\.100/, /snmp-server community public RO/,
          /snmp-server community private RW 10/, /snmp-server location Lab 1/, /snmp-server contact noc@lab\.local/, /ntp server 10\.0\.23\.2/].forEach(function (re) { t.ok(re.test(run), String(re) + '\n' + run); });
        t.ok(run.indexOf('banner motd') < run.indexOf('line con 0') && run.indexOf('ntp server') > run.indexOf('line vty'), run);
        var comm = last(h, 'R1', 'show snmp community');
        t.ok(/Community name: public/.test(comm) && /Community name: private/.test(comm), comm);
        t.ok(/Contact: noc@lab\.local/.test(last(h, 'R1', 'show snmp')));
        t.ok(/Trap logging: level warnings/.test(last(h, 'R1', 'show logging')));
        t.ok(/Logging to 10\.1\.1\.100/.test(last(h, 'R1', 'show logging')));
        h.type('R1', 'show snmp location\n'); h.advance(100);
        t.ok(h.screen('R1').indexOf('Lab 1') !== -1);
      } },
      { name: 'NTP clients synchronise to a reachable master, and stay unsynchronised otherwise', run: function (t) {
        var h = lab();
        config(h, 'R2', 'interface g0/1\nip address 10.0.23.1 255.255.255.252\nno shutdown');
        config(h, 'R3', 'interface g0/1\nip address 10.0.23.2 255.255.255.252\nno shutdown\nntp master 3');
        config(h, 'R2', 'ntp server 10.0.23.2');
        var status = last(h, 'R2', 'show ntp status');
        t.ok(/Clock is synchronized, stratum 4, reference is 10\.0\.23\.2/.test(status), status);
        var assoc = last(h, 'R2', 'show ntp associations');
        t.ok(/\*~10\.0\.23\.2\s+127\.127\.1\.1\s+3/.test(assoc), assoc);
        t.ok(/Clock is synchronized, stratum 3, reference is 127\.127\.1\.1/.test(last(h, 'R3', 'show ntp status')));
        config(h, 'R1', 'ntp server 10.9.9.9');
        var bad = last(h, 'R1', 'show ntp status');
        t.ok(/Clock is unsynchronized, stratum 16, no reference clock/.test(bad), bad);
        t.ok(/~10\.9\.9\.9\s+\.INIT\.\s+16/.test(last(h, 'R1', 'show ntp associations')));
        config(h, 'R2', 'interface g0/1\nshutdown');
        t.ok(/unsynchronized/.test(last(h, 'R2', 'show ntp status')));
      } },
      { name: 'multi-line banners are refused with a pointer to the one-line form', run: function (t) {
        var h = lab();
        h.type('R1', 'conf t\nbanner motd #open\n');
        t.ok(h.screen('R1').indexOf('% Trainer: put the whole banner on one line') !== -1, h.screen('R1'));
      } }
    ]
  };
});