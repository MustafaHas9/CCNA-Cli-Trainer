// tests/unit/engine-help-audit.test.js — Tab and "?" work on every keyword of every command, in every mode. [P1-07]
CT.define('tests/unit/engine-help-audit.test', ['app/challenge-env', 'engine/complete', 'engine/help', 'engine/matcher'], function (challengeEnv, complete, help, matcher) {
  'use strict';

  var world = challengeEnv.collect();
  var SAMPLE = { interface: 'g0/1', ifrange: 'g0/1', ipv4: '10.0.0.1', ipv6: '2001:db8::1', ipv6prefix: '2001:db8::/64', mac: '0011.2233.4455', word: 'x', line: 'x' };

  function sample(node) {
    if (node.type === 'number') return String(node.arg).split('-')[0];
    return SAMPLE[node.type] || 'x';
  }

  // -> the problems found, and how many keywords were checked.
  function audit(model) {
    var profile = world.profiles[model];
    var reg = world.registry;
    var env = { roots: reg.roots, modes: reg.modes, paramTypes: reg.paramTypes, deviceKind: profile.kind, profile: profile };
    var problems = [];
    var checked = 0;
    Object.keys(reg.roots).forEach(function (mode) {
      var seen = [];
      function visit(node, path, depth) {
        if (depth > 14 || seen.indexOf(node) !== -1) return;
        seen.push(node);
        var lead = path.length ? path.join(' ') + ' ' : '';
        var children = matcher.offeredChildren(node, env).filter(function (c) { return !c.hidden; });
        var words = children.filter(function (c) { return c.kind === 'keyword'; });
        words.forEach(function (child) {
          var word = child.text;
          var n = 1;
          while (n < word.length && words.filter(function (o) { return o.text.indexOf(word.slice(0, n)) === 0; }).length > 1) n++;
          var prefix = word.slice(0, n);
          var where = mode + ': "' + lead + prefix + '"';
          var tokens = path.map(function (t) { return { text: t, start: 0 }; });
          checked++;
          var tabbed = complete.complete(env, mode, lead + prefix);
          if (tabbed !== lead + word + ' ') problems.push(where + ' Tab gave ' + JSON.stringify(tabbed));
          var partial = help.partialWordList(env, mode, tokens, prefix);
          if (partial.error || partial.lines.join(' ').split(/\s+/).indexOf(word) === -1) problems.push(where + ' "?" mid-word does not list ' + word);
          var next = help.nextTokenList(env, mode, tokens.concat({ text: word, start: 0 }));
          if (next.error || !next.lines.length) problems.push(mode + ': "' + lead + word + ' ?" gave ' + (next.error || 'nothing'));
          visit(child, path.concat(word), depth + 1);
        });
        children.filter(function (c) { return c.kind === 'param'; }).forEach(function (c) { visit(c, path.concat(sample(c)), depth + 1); });
      }
      visit(reg.roots[mode], [], 0);
    });
    return { problems: problems, checked: checked };
  }

  return {
    suite: 'help-audit',
    env: 'any',
    cases: ['cisco-2911', 'cisco-2960', 'cisco-3560'].map(function (model) {
      return { name: model + ': every keyword completes with Tab and is listed by "?"', run: function (t) {
        var result = audit(model);
        t.ok(result.checked > 500, 'walked the command tree: ' + result.checked);
        t.equal(result.problems.length + ' problems\n' + result.problems.slice(0, 40).join('\n'), '0 problems\n');
      } };
    })
  };
});
