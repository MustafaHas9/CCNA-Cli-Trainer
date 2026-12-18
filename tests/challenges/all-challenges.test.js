// tests/challenges/all-challenges.test.js — every challenge is valid, solvable, and not already solved (ARCH §8.8). [P3-03]
CT.define('tests/challenges/all-challenges.test', [
  'tests/lib/harness', 'app/challenge-env', 'challenge/schema', 'challenge/instantiate'
], function (harness, challengeEnv, schema, instantiateLib) {
  'use strict';

  var env = challengeEnv.collect();

  // Lines the CLI prints when something went wrong; a clean solution produces none.
  var CLI_ERROR = /^(% (Invalid|Incomplete|Ambiguous|Unrecognized|Bad|Trainer)|Bad mask|% \S+ overlaps with)/m;

  function evaluate(view, check) {
    var v = env.rules[check.rule];
    return v.check(view, check, { evaluate: function (c) { return evaluate(view, c); } });
  }

  // Every check in a list, including those nested inside all / any / not.
  function walk(checks, fn) {
    checks.forEach(function (c) {
      fn(c);
      if (c.checks) walk(c.checks, fn);
      if (c.check) walk([c.check], fn);
    });
  }

  function rolesOf(challenge) {
    var preset = env.presets[challenge.lab.preset];
    return preset.devices.map(function (d) { return d.role; });
  }

  // A fresh challenge lab with a console open on every device (the start device in its start mode).
  function open(challenge) {
    var inst = instantiateLib.instantiate(challenge, env);
    var h = harness.create({ lab: inst.lab });
    var start = challenge.lab.start || { device: rolesOf(challenge)[0], mode: 'user-exec' };
    rolesOf(challenge).forEach(function (role) { h.open(role, role === start.device ? start.mode : 'user-exec'); });
    return h;
  }

  function typeSolution(h, challenge) {
    Object.keys(challenge.solution).forEach(function (role) { h.type(role, challenge.solution[role].join('\n') + '\n'); });
    h.advance(12000);
  }

  function results(h, challenge) {
    var view = h.view();
    return challenge.checks.map(function (c) { return evaluate(view, c); });
  }

  var cases = [];

  cases.push({ name: 'challenge ids are unique and every day exists as a pack', run: function (t) {
    var seen = {};
    var days = env.days.map(function (d) { return d.day; });
    env.challenges.forEach(function (c) {
      t.ok(!seen[c.id], 'duplicate id ' + c.id);
      seen[c.id] = true;
      t.ok(days.indexOf(c.day) !== -1, c.id + ': day ' + c.day + ' has no pack');
    });
    env.days.forEach(function (d) {
      d.challenges.forEach(function (c) { t.equal(c.day, d.day, c.id + ' sits in the wrong day file'); });
    });
  } });

  env.challenges.forEach(function (c) {
    cases.push({ name: c.id + ': schema is valid', run: function (t) {
      t.deepEqual(schema.validate(c, env), [], c.id + ' failed validation');
    } });

    if (c.type === 'quiz') {
      cases.push({ name: c.id + ': the right choice passes, every other choice and no answer fail', run: function (t) {
        var check = c.checks[0];
        c.choices.forEach(function (text, i) {
          var r = evaluate({ selectedChoice: function () { return i; } }, check);
          t.equal(r.pass, i === c.answer, c.id + ': choice ' + i + (i === c.answer ? ' should pass' : ' should fail'));
        });
        t.ok(!evaluate({ selectedChoice: function () { return null; } }, check).pass, c.id + ': unanswered must fail');
        t.equal(check.choice, c.answer, c.id + ': the check must name the answer index');
      } });
      cases.push({ name: c.id + ': has a hint, an explanation and distinct choices', run: function (t) {
        t.ok(c.hints.length >= 1 && c.explanation.length > 20, c.id + ' needs a hint and a real explanation');
        t.equal(c.choices.filter(function (x, i) { return c.choices.indexOf(x) === i; }).length, c.choices.length, c.id + ': duplicate choices');
      } });
      return;
    }

    cases.push({ name: c.id + ': setup replays cleanly and the checks resolve', run: function (t) {
      var h = open(c);
      var view = h.view();
      var hasCommandCheck = false;
      walk(c.checks, function (ch) {
        if (ch.rule !== 'command.executed') return;
        hasCommandCheck = true;
        t.ok(view.resolveCommand(ch.command, ch.device, ch.mode), c.id + ': "' + ch.command + '" is not a command');
      });
      if (c.type === 'recall') t.ok(hasCommandCheck, c.id + ': a recall challenge needs command.executed');
    } });

    cases.push({ name: c.id + ': is not already solved', run: function (t) {
      var res = results(open(c), c);
      t.ok(res.some(function (r) { return !r.pass; }), c.id + ': every check already passes on the fresh lab');
    } });

    cases.push({ name: c.id + ': typing the solution produces no CLI errors', run: function (t) {
      var h = open(c);
      typeSolution(h, c);
      rolesOf(c).forEach(function (role) {
        var m = CLI_ERROR.exec(h.screen(role));
        t.ok(!m, c.id + ': ' + role + ' printed an error: "' + (m && m[0]) + '"');
      });
    } });

    cases.push({ name: c.id + ': after the solution every check passes', run: function (t) {
      var h = open(c);
      typeSolution(h, c);
      var res = results(h, c);
      c.checks.forEach(function (ch, i) {
        t.ok(res[i].pass, c.id + ': check ' + i + ' (' + ch.rule + ') fails after the solution: ' + res[i].detail);
      });
    } });

    cases.push({ name: c.id + ': has at least one hint and an explanation', run: function (t) {
      t.ok(c.hints.length >= 1 && c.explanation.length > 20, c.id + ' needs a hint and a real explanation');
    } });
  });

  return { suite: 'challenges', env: 'any', cases: cases };
});
