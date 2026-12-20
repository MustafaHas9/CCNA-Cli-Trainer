// tests/challenges/all-labs.test.js — every lab builds, is not already solved, and its solution passes every task.
CT.define('tests/challenges/all-labs.test', [
  'tests/lib/harness', 'app/challenge-env', 'app/lab-catalog'
], function (harness, challengeEnv, catalog) {
  'use strict';

  var env = challengeEnv.collect();
  var CLI_ERROR = /^(% (Invalid|Incomplete|Ambiguous|Unrecognized|Bad|Trainer)|Bad mask|% \S+ overlaps with|'.*' is not recognized)/m;

  function open(lab) {
    var inst = catalog.instantiate(lab, env);
    var h = harness.create({ lab: inst.lab });
    lab.devices.forEach(function (d) { h.open(d.name, 'user-exec'); });
    return h;
  }

  function solve(h, lab) {
    var pcs = lab.devices.filter(function (d) { return d.model === 'pc'; }).map(function (d) { return d.name; });
    Object.keys(lab.solution).forEach(function (role) {
      // A PC is a Command Prompt: no "enable", and each command finishes before the next is typed.
      if (pcs.indexOf(role) === -1) { h.type(role, ['enable'].concat(lab.solution[role]).join('\n') + '\n'); h.advance(3000); return; }
      lab.solution[role].forEach(function (line) { h.type(role, line + '\n'); h.advance(10000); });
    });
    h.advance(60000);
  }

  var cases = [];
  catalog.collect().forEach(function (lab) {
    cases.push({ name: lab.id + ': builds, and no config task is already done', run: function (t) {
      var h = open(lab);
      catalog.grade({ lab: lab, view: h.view() }, env).forEach(function (r, i) {
        if (r) t.ok(!r.pass, lab.id + ': task ' + (i + 1) + ' already passes');
      });
    } });
    cases.push({ name: lab.id + ': the solution passes every task without CLI errors', run: function (t) {
      var h = open(lab);
      solve(h, lab);
      Object.keys(lab.solution).forEach(function (role) {
        var m = CLI_ERROR.exec(h.screen(role));
        t.ok(!m, lab.id + ': ' + role + ' printed "' + (m && m[0]) + '"');
      });
      catalog.grade({ lab: lab, view: h.view() }, env).forEach(function (r, i) {
        if (r) t.ok(r.pass, lab.id + ': task ' + (i + 1) + ' fails: ' + r.failed.join('; '));
      });
    } });
    cases.push({ name: lab.id + ': question answers are in range', run: function (t) {
      lab.tasks.forEach(function (task) {
        if (task.question) t.ok(task.question.answer >= 0 && task.question.answer < task.question.choices.length, lab.id);
      });
    } });
  });

  return { suite: 'labs', env: 'any', cases: cases };
});
