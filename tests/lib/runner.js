// tests/lib/runner.js — collects and runs test suites defined via CT.define('tests/...test', ...). [P1-02]
CT.define('tests/lib/runner', ['tests/lib/assert'], function (assertLib) {
  'use strict';

  function collectSuites(filter) {
    var all = CT.requireAll('tests/');
    var suites = [];
    all.forEach(function (entry) {
      if (!/\.test$/.test(entry.id)) return;
      if (filter && entry.id.indexOf(filter) === -1) return;
      var s = entry.exports;
      if (s && s.suite && Array.isArray(s.cases)) suites.push(s);
    });
    return suites;
  }

  function run(opts) {
    opts = opts || {};
    var env = opts.env || 'any';
    var suites = collectSuites(opts.filter);
    var results = { total: 0, passed: 0, failed: 0, failures: [], cases: [] };

    suites.forEach(function (suite) {
      var suiteEnv = suite.env || 'any';
      if (suiteEnv !== 'any' && suiteEnv !== env) return;
      suite.cases.forEach(function (testCase) {
        results.total++;
        var label = suite.suite + ' › ' + testCase.name;
        try {
          var t = assertLib;
          var p = testCase.run(t);
          if (p && typeof p.then === 'function') {
            throw new Error('Async test cases are not supported by this runner (' + label + ')');
          }
          results.passed++;
          results.cases.push({ label: label, ok: true });
        } catch (e) {
          results.failed++;
          results.cases.push({ label: label, ok: false, error: e });
          results.failures.push({ label: label, error: e });
        }
      });
    });

    return results;
  }

  return { run: run, collectSuites: collectSuites };
});
