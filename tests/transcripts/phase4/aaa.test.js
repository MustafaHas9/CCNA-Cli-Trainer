// tests/transcripts/phase4/aaa.test.js — aaa new-model, method lists, TACACS+/RADIUS servers and AAA-governed logins. [P4-21]
CT.define('tests/transcripts/phase4/aaa.test', ['tests/lib/harness'], function (harness) {
  'use strict';

  function open() {
    var h = harness.create({ preset: 'r1-only' });
    h.open('R1');
    h.type('R1', 'enable\nterminal length 0\n');
    return h;
  }
  function config(h, lines) { h.type('R1', 'conf t\n' + lines + '\nend\n'); }
  function out(h, command) { h.type('R1', command + '\n'); return h.screen('R1').split('#' + command).pop(); }

  return {
    suite: 'phase4-aaa',
    env: 'any',
    cases: [
      { name: 'aaa lists and servers render in the running-config in IOS order', run: function (t) {
        var h = open();
        config(h, 'username admin secret cisco\naaa new-model\naaa authentication login default group tacacs+ local\naaa authentication login CONSOLE none\naaa authentication enable default enable\naaa authorization exec default local\naaa authorization commands 15 default local\naaa accounting exec default start-stop group radius\n' +
          'tacacs server TAC1\naddress ipv4 10.0.0.5\nkey cisco123\ntimeout 5\nexit\nradius server RAD1\naddress ipv4 10.0.0.6\nkey 0 radkey\nexit\nradius-server host 10.0.0.8 auth-port 1812 key oldrad\nline console 0\nlogin authentication CONSOLE');
        var r = out(h, 'show running-config');
        var order = ['aaa new-model', 'aaa authentication login default group tacacs+ local', 'aaa authentication login CONSOLE none', 'aaa authentication enable default enable',
          'aaa authorization exec default local', 'aaa authorization commands 15 default local', 'aaa accounting exec default start-stop group radius', 'aaa session-id common', 'username admin secret 5'];
        var at = -1;
        order.forEach(function (line) { var i = r.indexOf(line); t.ok(i > at, 'line "' + line + '" in order: ' + r); at = i; });
        t.ok(/tacacs server TAC1\n address ipv4 10\.0\.0\.5\n timeout 5\n key cisco123/.test(r), r);
        t.ok(/radius server RAD1\n address ipv4 10\.0\.0\.6 auth-port 1645 acct-port 1646\n key radkey/.test(r), r);
        t.ok(/radius-server host 10\.0\.0\.8 auth-port 1812 acct-port 1646 key oldrad/.test(r), r);
        t.ok(/line con 0\n[^\n]*\n? ?login authentication CONSOLE/.test(r) || /login authentication CONSOLE/.test(r), r);
      } },
      { name: 'aaa lists need aaa new-model, bad methods are refused and no aaa new-model clears the lists', run: function (t) {
        var h = open();
        var early = out(h, 'conf t\naaa authentication login default local');
        t.ok(/Invalid input/.test(early), early);
        config(h, 'aaa new-model');
        var bad = out(h, 'conf t\naaa authentication login default radius');
        t.ok(/Invalid input/.test(bad), bad);
        config(h, 'aaa authentication login default local\nno aaa authentication login default');
        t.ok(!/aaa authentication/.test(out(h, 'show running-config')), 'list removed');
        config(h, 'aaa authentication login default local\nno aaa new-model');
        t.ok(!/aaa new-model|aaa authentication/.test(out(h, 'show running-config')), 'aaa removed');
      } },
      { name: 'console login with local authentication asks for username and password', run: function (t) {
        var h = open();
        config(h, 'username admin secret cisco\naaa new-model\naaa authentication login default local');
        h.type('R1', 'exit\n\n');
        t.ok(/User Access Verification\s+Username: $/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'admin\nwrong\n');
        t.ok(/% Authentication failed\s+Username: $/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'admin\ncisco\n');
        t.ok(/Router>$/.test(h.screen('R1')), h.screen('R1'));
      } },
      { name: 'an unreachable server group is skipped and local takes over; group alone locks the console out', run: function (t) {
        var h = open();
        config(h, 'username admin secret cisco\ntacacs server TAC1\naddress ipv4 10.0.0.5\nkey k\nexit\naaa new-model\naaa authentication login default group tacacs+ local');
        h.type('R1', 'exit\n\nadmin\ncisco\n');
        t.ok(/Router>$/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'enable\nconf t\naaa authentication login default group tacacs+\nend\nexit\n\n');
        var s = h.screen('R1');
        t.ok(/(% Authentication failed\s+){3}Press RETURN to get started\./.test(s), s);
      } },
      { name: 'login authentication on the console line selects another list', run: function (t) {
        var h = open();
        config(h, 'username admin secret cisco\naaa new-model\naaa authentication login default local\naaa authentication login CONSOLE none\nline console 0\nlogin authentication CONSOLE');
        h.type('R1', 'exit\n\n');
        t.ok(/User Access Verification\s+Router>$/.test(h.screen('R1')), h.screen('R1'));
      } },
      { name: 'aaa authentication enable uses the enable password, none lets anyone in', run: function (t) {
        var h = open();
        config(h, 'enable secret topsecret\naaa new-model\naaa authentication enable default enable');
        h.type('R1', 'disable\nenable\n');
        t.ok(/Password: $/.test(h.screen('R1')), h.screen('R1'));
        h.type('R1', 'topsecret\n');
        t.ok(/Router#$/.test(h.screen('R1')), h.screen('R1'));
        config(h, 'aaa authentication enable default none');
        h.type('R1', 'disable\nenable\n');
        t.ok(/Router#$/.test(h.screen('R1')), h.screen('R1'));
        config(h, 'aaa authentication enable default group tacacs+');
        h.type('R1', 'disable\nenable\n');
        t.ok(/% Error in authentication\./.test(h.screen('R1')), h.screen('R1'));
      } }
    ]
  };
});