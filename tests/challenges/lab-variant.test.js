// tests/challenges/lab-variant.test.js — every lab stays solvable with varied addresses, VLANs and ports. [P3-04]
CT.define('tests/challenges/lab-variant.test', ['tests/lib/harness', 'app/challenge-env', 'app/lab-catalog', 'app/lab-variant'], function (harness, challengeEnv, catalog, variant) {
  'use strict';

  var env = challengeEnv.collect();
  var CLI_ERROR = /^(% (Invalid|Incomplete|Ambiguous|Unrecognized|Bad|Trainer)|Bad mask|% \S+ overlaps with|'.*' is not recognized)/m;
  var SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

  // What is wrong with one variant of a lab: [] when it starts unsolved and its solution passes.
  function problems(lab) {
    var out = [];
    var h = harness.create({ lab: catalog.instantiate(lab, env).lab });
    lab.devices.forEach(function (d) { h.open(d.name, 'user-exec'); });
    function grade() { return catalog.grade({ lab: lab, view: h.view() }, env); }
    grade().forEach(function (r, i) { if (r && r.pass) out.push('task ' + (i + 1) + ' already passes'); });
    Object.keys(lab.solution).forEach(function (role) {
      var pc = lab.devices.filter(function (d) { return d.name === role; })[0].model === 'pc';
      if (!pc) { h.type(role, ['enable'].concat(lab.solution[role]).join('\n') + '\n'); h.advance(3000); return; }
      lab.solution[role].forEach(function (line) { h.type(role, line + '\n'); h.advance(10000); });
    });
    h.advance(60000);
    Object.keys(lab.solution).forEach(function (role) {
      var m = CLI_ERROR.exec(h.screen(role));
      if (m) out.push(role + ' printed "' + m[0] + '"');
    });
    grade().forEach(function (r, i) { if (r && !r.pass) out.push('task ' + (i + 1) + ' fails: ' + r.failed.join('; ')); });
    return out;
  }

  var cases = catalog.collect().map(function (lab) {
    return { name: lab.id + ': varied copies are solvable', run: function (t) {
      SEEDS.forEach(function (seed) { t.equal(problems(variant.apply(lab, seed)).join(' | '), '', 'seed ' + seed); });
    } };
  });

  cases.push({ name: 'a seed changes the values, repeatably, and seed 0 changes nothing', run: function (t) {
    var lab = catalog.collect()[0];
    t.equal(JSON.stringify(variant.apply(lab, 0)), JSON.stringify(lab));
    t.equal(JSON.stringify(variant.apply(lab, 5)), JSON.stringify(variant.apply(lab, 5)));
    var texts = [1, 2, 3, 4].map(function (s) { return variant.apply(lab, s).scenario + JSON.stringify(variant.apply(lab, s).solution); });
    t.ok(texts.some(function (x) { return x !== texts[0]; }), 'seeds differ');
    t.equal(variant.apply(lab, 3).id, lab.id);
  } });

  return { suite: 'lab-variant', env: 'any', cases: cases };
});
