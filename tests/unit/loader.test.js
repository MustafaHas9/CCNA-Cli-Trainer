// tests/unit/loader.test.js — unit tests for the module loader (define/require/requireAll, layers, cycles). [P1-02]
CT.define('tests/unit/loader.test', [], function () {
  'use strict';

  return {
    suite: 'loader',
    env: 'any',
    cases: [
      {
        name: 'define then require returns the factory result, instantiated lazily and once',
        run: function (t) {
          var calls = 0;
          CT.define('tests/fixtures/loader-a', [], function () { calls++; return { n: calls }; });
          t.equal(calls, 0, 'factory must not run at define time');
          var a1 = CT.require('tests/fixtures/loader-a');
          var a2 = CT.require('tests/fixtures/loader-a');
          t.equal(calls, 1, 'factory runs exactly once');
          t.equal(a1, a2, 'require returns the same cached instance');
        }
      },
      {
        name: 'require of a missing module throws MissingModule',
        run: function (t) {
          t.throws(function () { CT.require('tests/fixtures/does-not-exist'); }, /MissingModule/);
        }
      },
      {
        name: 'a dependency cycle throws ModuleCycleError',
        run: function (t) {
          CT.define('tests/fixtures/cycle-a', ['tests/fixtures/cycle-b'], function (b) { return { b: b }; });
          CT.define('tests/fixtures/cycle-b', ['tests/fixtures/cycle-a'], function (a) { return { a: a }; });
          t.throws(function () { CT.require('tests/fixtures/cycle-a'); }, /ModuleCycleError/);
        }
      },
      {
        name: 'commands/* may not depend on sim/* (LayerViolation)',
        run: function (t) {
          CT.define('commands/__fixture_bad_dep', ['sim/clock'], function () { return {}; });
          t.throws(function () { CT.require('commands/__fixture_bad_dep'); }, /LayerViolation/);
        }
      },
      {
        name: 'ui/* may not depend on engine/* (LayerViolation)',
        run: function (t) {
          CT.define('ui/__fixture_bad_dep', ['engine/matcher'], function () { return {}; });
          t.throws(function () { CT.require('ui/__fixture_bad_dep'); }, /LayerViolation/);
        }
      },
      {
        name: 'requireAll returns sorted ids under a prefix and skips _-prefixed segments',
        run: function (t) {
          CT.define('tests/fixtures/scan/zeta', [], function () { return 1; });
          CT.define('tests/fixtures/scan/alpha', [], function () { return 2; });
          CT.define('tests/fixtures/scan/_lib/hidden', [], function () { return 3; });
          var found = CT.requireAll('tests/fixtures/scan/').map(function (e) { return e.id; });
          t.deepEqual(found, ['tests/fixtures/scan/alpha', 'tests/fixtures/scan/zeta']);
        }
      },
      {
        name: 'duplicate define throws DuplicateModule',
        run: function (t) {
          CT.define('tests/fixtures/dup', [], function () { return {}; });
          t.throws(function () { CT.define('tests/fixtures/dup', [], function () { return {}; }); }, /DuplicateModule/);
        }
      }
    ]
  };
});
