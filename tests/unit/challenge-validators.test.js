// tests/unit/challenge-validators.test.js — every validator rule: one passing and one failing case (P3-02). [P3-02]
CT.define('tests/unit/challenge-validators.test', ['tests/lib/harness', 'app/challenge-env'], function (harness, challengeEnv) {
  'use strict';

  var RULES = challengeEnv.collect().rules;

  function evaluate(view, check) {
    var v = RULES[check.rule];
    if (!v) throw new Error('no such rule ' + check.rule);
    return v.check(view, check, { evaluate: function (c) { return evaluate(view, c); } });
  }

  // A cabled R1 + SW1 lab; `keys` per role are typed in order (each starts at user EXEC).
  function lab(typed) {
    var h = harness.create({ preset: 'r1-sw1' });
    h.open('R1');
    h.open('SW1');
    Object.keys(typed || {}).forEach(function (role) { h.type(role, typed[role]); });
    h.advance(1000);
    return h;
  }

  var CFG = 'enable\nconf t\n';
  var R1_IP = CFG + 'hostname Edge\nenable secret cisco\nenable password plain\nservice password-encryption\n' +
    'line con 0\npassword conpass\nlogin\nexec-timeout 5 30\nlogging synchronous\nexit\n' +
    'interface g0/0\nip address 192.168.1.1 255.255.255.0\ndescription ## to SW1 ##\nno shutdown\nspeed 100\nduplex full\nend\n';

  // [rule, params, passing, failing]  (params are the check object minus `rule`)
  var CASES = [
    ['hostname.is', { device: 'R1', value: 'Edge' }, { device: 'R1', value: 'edge' }],
    ['enable.secret', { device: 'R1', set: true, password: 'cisco' }, { device: 'R1', set: true, password: 'wrong' }],
    ['enable.password', { device: 'R1', set: true, password: 'plain', encrypted: true }, { device: 'R1', set: false }],
    ['service.passwordEncryption', { device: 'R1', enabled: true }, { device: 'R1', enabled: false }],
    ['line.password', { device: 'R1', line: 'con 0', set: true, password: 'conpass' }, { device: 'R1', line: 'vty 0 4', set: true }],
    ['line.login', { device: 'R1', line: 'con 0', value: true }, { device: 'R1', line: 'aux 0', value: true }],
    ['line.option', { device: 'R1', line: 'con 0', execTimeout: [5, 30], loggingSynchronous: true }, { device: 'R1', line: 'con 0', execTimeout: [10, 0] }],
    ['interface.ip', { device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0' }, { device: 'R1', interface: 'g0/0', ip: '192.168.1.2', mask: '255.255.255.0' }],
    ['interface.noIp', { device: 'R1', interface: 'g0/1' }, { device: 'R1', interface: 'g0/0' }],
    ['interface.description', { device: 'R1', interface: 'Gi0/0', equals: '## to SW1 ##' }, { device: 'R1', interface: 'g0/0', equals: 'other' }],
    ['interface.admin', { device: 'R1', interface: 'g0/0', shutdown: false }, { device: 'R1', interface: 'g0/0', shutdown: true }],
    ['interface.state', { device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up' }, { device: 'R1', interface: 'g0/1', status: 'up', protocol: 'up' }],
    ['interface.speed', { device: 'R1', interface: 'g0/0', value: '100' }, { device: 'R1', interface: 'g0/0', value: 'auto' }],
    ['interface.duplex', { device: 'R1', interface: 'g0/0', value: 'full' }, { device: 'R1', interface: 'g0/0', value: 'half' }],
    ['interface.oper', { device: 'R1', interface: 'g0/0', speed: 100, duplex: 'full' }, { device: 'R1', interface: 'g0/0', speed: 1000 }],
    ['interfaces.shutdownAllExcept', { device: 'R1', except: ['g0/0'] }, { device: 'R1', except: ['g0/1'] }],
    ['ping', { from: 'R1', to: '192.168.1.1', expect: 'success' }, { from: 'R1', to: '10.9.9.9', expect: 'success' }],
    ['cdp.neighbor', { device: 'R1', interface: 'g0/0', neighbor: 'Switch' }, { device: 'R1', interface: 'g0/0', neighbor: 'Nobody' }],
    ['startup.saved', { device: 'R1' }, { device: 'SW1' }],
    ['startup.contains', { device: 'R1', line: 'ip address 192.168.1.1 255.255.255.0', under: 'interface GigabitEthernet0/0' }, { device: 'R1', line: 'ip address 9.9.9.9 255.255.255.0' }],
    ['running.contains', { device: 'R1', line: 'interface GigabitEthernet0/0' }, { device: 'R1', line: 'interface GigabitEthernet0/9' }],
    ['mode.is', { device: 'R1', mode: 'priv-exec' }, { device: 'R1', mode: 'user-exec' }]
  ];

  var cases = CASES.map(function (row) {
    return { name: row[0] + ': passes when true and fails when not', run: function (t) {
      var h = lab({ R1: R1_IP + 'write memory\n' });
      var view = h.view();
      var good = evaluate(view, Object.assign({ rule: row[0] }, row[1]));
      t.ok(good.pass, row[0] + ' should pass (' + good.detail + ')');
      if (row[2]) t.ok(!evaluate(view, Object.assign({ rule: row[0] }, row[2])).pass, row[0] + ' should fail');
    } };
  });

  cases.push({ name: 'link.noDuplexMismatch passes on a healthy cable and fails on a mismatched one', run: function (t) {
    var ok = lab({ R1: 'enable\nconf t\nint g0/0\nno shutdown\nend\n' });
    t.ok(evaluate(ok.view(), { rule: 'link.noDuplexMismatch', device: 'SW1', interface: 'f0/1' }).pass);
    var h = lab({ R1: 'enable\nconf t\nint g0/0\nno shutdown\nspeed 100\nduplex full\nend\n' });
    t.ok(!evaluate(h.view(), { rule: 'link.noDuplexMismatch', device: 'SW1', interface: 'f0/1' }).pass);
  } });

  cases.push({ name: 'lldp.neighbor passes once both ends run LLDP and fails with LLDP off', run: function (t) {
    var on = lab({ R1: 'enable\nconf t\nint g0/0\nno shutdown\nexit\nlldp run\nend\n', SW1: 'enable\nconf t\nhostname SW1\nlldp run\nend\n' });
    var rule = { rule: 'lldp.neighbor', device: 'R1', interface: 'g0/0', neighbor: 'SW1' };
    t.ok(evaluate(on.view(), rule).pass, 'both ends run lldp');
    var off = lab({ R1: 'enable\nconf t\nint g0/0\nno shutdown\nend\n', SW1: 'enable\nconf t\nhostname SW1\nend\n' });
    t.ok(!evaluate(off.view(), rule).pass, 'lldp is off by default');
  } });

  cases.push({ name: 'enable.secret with set:false and the no-secret case', run: function (t) {
    var h = lab({});
    t.ok(evaluate(h.view(), { rule: 'enable.secret', device: 'R1', set: false }).pass);
    t.ok(!evaluate(h.view(), { rule: 'enable.secret', device: 'R1', set: true }).pass);
  } });

  cases.push({ name: 'all / any / not combine other checks', run: function (t) {
    var h = lab({ R1: R1_IP });
    var yes = { rule: 'hostname.is', device: 'R1', value: 'Edge' };
    var no = { rule: 'hostname.is', device: 'R1', value: 'Other' };
    var view = h.view();
    t.ok(evaluate(view, { rule: 'all', checks: [yes, yes] }).pass);
    t.ok(!evaluate(view, { rule: 'all', checks: [yes, no] }).pass);
    t.ok(evaluate(view, { rule: 'any', checks: [no, yes] }).pass);
    t.ok(!evaluate(view, { rule: 'any', checks: [no, no] }).pass);
    t.ok(evaluate(view, { rule: 'not', check: no }).pass);
    t.ok(!evaluate(view, { rule: 'not', check: yes }).pass);
  } });

  function executed(h, command, mode) {
    return evaluate(h.view(), { rule: 'command.executed', device: 'R1', command: command, mode: mode }).pass;
  }

  cases.push({ name: 'command.executed passes for the abbreviation, the do form, and the full form', run: function (t) {
    var h = lab({ R1: 'enable\nsh ip int br\n' });
    t.ok(executed(h, 'show ip interface brief'));
    var h2 = lab({ R1: 'enable\nconf t\ndo show ip interface brief\n' });
    t.ok(executed(h2, 'show ip interface brief'));
    var h3 = lab({ R1: 'enable\nshow ip interface brief\n' });
    t.ok(executed(h3, 'show ip interface brief'));
  } });

  cases.push({ name: 'command.executed fails for a different command and for a mistyped one', run: function (t) {
    var h = lab({ R1: 'enable\nshow ip interface\n' });
    t.ok(!executed(h, 'show ip interface brief'), 'a different command');
    var h2 = lab({ R1: 'enable\nsho ip intrface brief\n' });
    t.ok(!executed(h2, 'show ip interface brief'), 'a mistyped command');
  } });

  cases.push({ name: 'command.executed tells "no" apart and honours minCount', run: function (t) {
    var h = lab({ R1: 'enable\nconf t\nint g0/0\nno shutdown\nend\n' });
    t.ok(executed(h, 'no shutdown', 'config-if'));
    t.ok(!executed(h, 'shutdown', 'config-if'));
    var view = h.view();
    t.ok(!evaluate(view, { rule: 'command.executed', device: 'R1', command: 'no shutdown', mode: 'config-if', minCount: 2 }).pass);
  } });

  cases.push({ name: 'running.contains matches the rendered config, not the typed text', run: function (t) {
    var h = lab({ R1: 'enable\nconf t\nint g0/0\nip address 10.0.0.1 255.0.0.0\nend\n' });
    var view = h.view();
    t.ok(evaluate(view, { rule: 'running.contains', device: 'R1', line: 'interface GigabitEthernet0/0' }).pass);
    t.ok(!evaluate(view, { rule: 'running.contains', device: 'R1', line: 'int g0/0' }).pass);
  } });

  return { suite: 'challenge-validators', env: 'any', cases: cases };
});
