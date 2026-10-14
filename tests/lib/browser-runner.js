// tests/lib/browser-runner.js — renders test results as a page; entry point for the tests build. [P1-02]
CT.define('tests/lib/browser-runner', ['tests/lib/runner'], function (runner) {
  'use strict';

  function start(root) {
    while (root.firstChild) root.removeChild(root.firstChild);

    var results = runner.run({ env: 'browser' });

    var summary = document.createElement('pre');
    summary.id = 'ct-test-summary';
    summary.textContent = (results.failed === 0 ? 'PASS ' : 'FAIL ') + results.passed + '/' + results.total;
    root.appendChild(summary);

    var failures = document.createElement('pre');
    failures.id = 'ct-test-failures';
    var lines = [];
    results.failures.forEach(function (f) {
      lines.push('FAIL ' + f.label);
      lines.push(String(f.error && f.error.message ? f.error.message : f.error));
    });
    failures.textContent = lines.join('\n');
    root.appendChild(failures);

    var list = document.createElement('ul');
    results.cases.forEach(function (c) {
      var li = document.createElement('li');
      li.textContent = (c.ok ? 'PASS ' : 'FAIL ') + c.label;
      li.className = c.ok ? 'ct-pass' : 'ct-fail';
      list.appendChild(li);
    });
    root.appendChild(list);
  }

  return { start: start };
});
