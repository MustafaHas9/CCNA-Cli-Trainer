// tests/unit/challenge-schema.test.js — challenge validation messages and lab instantiation (P3-01). [P3-01]
CT.define('tests/unit/challenge-schema.test', [
  'challenge/schema', 'challenge/instantiate', 'app/plugins', 'content/presets/r1-sw1', 'content/presets/r1-only',
  'devices/cisco-2911', 'devices/cisco-2960', 'model/lab'
], function (schema, instantiate, plugins, r1sw1, r1only, p2911, p2960, labLib) {
  'use strict';

  var RULES = {
    'interface.ip': { params: { device: 'role', interface: 'string', ip: 'ip', mask: 'ip' } },
    'interface.description': { params: { device: 'role', interface: 'string', 'equals?': 'string', 'contains?': 'string' } },
    'interface.state': { params: { device: 'role', interface: 'string', status: 'string', protocol: 'string' } },
    'interface.admin': { params: { device: 'role', interface: 'string', shutdown: 'bool' } }
  };

  function env() {
    return {
      presets: { 'r1-sw1': r1sw1, 'r1-only': r1only },
      profiles: { 'cisco-2911': p2911, 'cisco-2960': p2960 },
      rules: RULES,
      registry: plugins.collect()
    };
  }

  // The example in ARCHITECTURE §8.1.
  function example() {
    return {
      id: 'd08-cfg-r1-g00', version: 1, type: 'config', day: 8, title: 'Bring up R1 G0/0', difficulty: 1,
      tags: ['ip-address', 'shutdown', 'description'], blueprint: ['v1.1:1.6'],
      lab: {
        preset: 'r1-sw1',
        devices: { R1: { config: ['hostname R1'], saveStartup: false }, SW1: { config: ['hostname SW1'] } },
        start: { device: 'R1', mode: 'user-exec' }
      },
      task: 'Configure R1 G0/0 with 192.168.1.1/24, describe it as "## to SW1 ##", and enable it.',
      hints: ['Enter interface mode with "interface g0/0".', 'Router interfaces are shut down by default.'],
      checks: [
        { rule: 'interface.ip', device: 'R1', interface: 'g0/0', ip: '192.168.1.1', mask: '255.255.255.0' },
        { rule: 'interface.description', device: 'R1', interface: 'g0/0', equals: '## to SW1 ##' },
        { rule: 'interface.state', device: 'R1', interface: 'g0/0', status: 'up', protocol: 'up', label: 'R1 G0/0 is up/up' }
      ],
      solution: { R1: ['enable', 'configure terminal', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'description ## to SW1 ##', 'no shutdown', 'end'] },
      explanation: 'Router interfaces default to administratively down...'
    };
  }

  return {
    suite: 'challenge-schema',
    env: 'any',
    cases: [
      { name: 'the ARCHITECTURE §8.1 example is valid', run: function (t) {
        t.deepEqual(schema.validate(example(), env()), []);
      } },

      { name: 'an unknown rule is reported with its path', run: function (t) {
        var c = example();
        c.checks[1].rule = 'interface.ipp';
        t.deepEqual(schema.validate(c, env()), ['checks[1].rule: unknown rule "interface.ipp"']);
      } },

      { name: 'a role the preset does not have is reported', run: function (t) {
        var c = example();
        c.lab.devices.R9 = { config: [] };
        t.deepEqual(schema.validate(c, env()), ['lab.devices.R9: role not in preset r1-sw1']);
      } },

      { name: 'missing and mistyped check parameters are named', run: function (t) {
        var c = example();
        delete c.checks[0].mask;
        c.checks[0].ip = 'not-an-ip';
        c.checks[2].device = 'RX';
        var errors = schema.validate(c, env());
        t.ok(errors.indexOf('checks[0].mask: required by rule "interface.ip"') !== -1);
        t.ok(errors.indexOf('checks[0].ip: expected an IPv4 address') !== -1);
        t.ok(errors.indexOf('checks[2].device: unknown role "RX"') !== -1);
      } },

      { name: 'all / any / not are checked recursively', run: function (t) {
        var c = example();
        c.checks = [{ rule: 'all', checks: [{ rule: 'not', check: { rule: 'interface.admin', device: 'R1', interface: 'g0/0', shutdown: true } }, { rule: 'nope' }] }];
        t.deepEqual(schema.validate(c, env()), ['checks[0].checks[1].rule: unknown rule "nope"']);
        c.checks = [{ rule: 'not' }];
        t.deepEqual(schema.validate(c, env()), ['checks[0].check: needs one check']);
      } },

      { name: 'the basic fields each have a clear message', run: function (t) {
        var c = example();
        c.id = 'Bad Id';
        c.type = 'bogus';
        c.difficulty = 5;
        c.hints = [];
        c.solution = { R1: 'enable' };
        var errors = schema.validate(c, env());
        t.ok(errors.some(function (e) { return e.indexOf('id: ') === 0; }));
        t.ok(errors.some(function (e) { return e.indexOf('type: ') === 0; }));
        t.ok(errors.some(function (e) { return e.indexOf('difficulty: ') === 0; }));
        t.ok(errors.some(function (e) { return e.indexOf('hints: ') === 0; }));
        t.ok(errors.some(function (e) { return e.indexOf('solution.R1: ') === 0; }));
      } },

      { name: 'an unknown preset stops the role checks cleanly', run: function (t) {
        var c = example();
        c.lab.preset = 'r9';
        t.deepEqual(schema.validate(c, env()), ['lab.preset: unknown preset "r9"']);
      } },

      { name: 'instantiate builds a fresh lab with the setup applied and an empty command log', run: function (t) {
        var e = env();
        var inst = instantiate.instantiate(example(), e);
        var r1 = labLib.deviceByRole(inst.lab, 'R1');
        t.equal(r1.running.hostname, 'R1');
        t.equal(labLib.deviceByRole(inst.lab, 'SW1').running.hostname, 'SW1');
        t.equal(inst.deviceId('R1'), 'dev-r1');
        t.deepEqual(r1.runtime.commandLog, []);
        var other = instantiate.instantiate(example(), e);
        t.ok(other.lab !== inst.lab, 'every call is a new lab');
      } },

      { name: 'saveStartup stores the rendered config as the startup config', run: function (t) {
        var c = example();
        c.lab.devices.R1 = { config: ['hostname Saved'], saveStartup: true };
        var r1 = labLib.deviceByRole(instantiate.instantiate(c, env()).lab, 'R1');
        t.ok(r1.startupText.indexOf('hostname Saved') !== -1);
      } },

      { name: 'a setup line that fails throws with the role and line number', run: function (t) {
        var c = example();
        c.lab.devices.R1 = { config: ['hostname R1', 'interface g0/0', 'ip adres 1.1.1.1 255.0.0.0'] };
        t.throws(function () { instantiate.instantiate(c, env()); }, /Setup for R1 failed at line 3/);
        try { instantiate.instantiate(c, env()); } catch (e) {
          t.equal(e.role, 'R1');
          t.equal(e.lineNo, 3);
        }
      } }
    ]
  };
});
