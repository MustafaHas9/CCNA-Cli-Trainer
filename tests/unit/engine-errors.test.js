// tests/unit/engine-errors.test.js — IOS error text and caret positioning tests. [P1-06]
CT.define('tests/unit/engine-errors.test', ['engine/errors'], function (errors) {
  'use strict';
  return {
    suite: 'engine-errors',
    env: 'any',
    cases: [
      { name: 'caretLine places ^ under the right column', run: function (t) {
        t.equal(errors.caretLine(7, 8), '               ^');
      } },
      { name: 'caretLine for "Router(config)#interface g0/3" points at the "3"', run: function (t) {
        var prompt = 'Router(config)#';
        t.equal(errors.caretLine(prompt.length, 13), new Array(prompt.length + 13 + 1).join(' ') + '^');
      } },
      { name: 'invalidInput text', run: function (t) { t.equal(errors.invalidInput(), "% Invalid input detected at '^' marker."); } },
      { name: 'incompleteCommand text', run: function (t) { t.equal(errors.incompleteCommand(), '% Incomplete command.'); } },
      { name: 'ambiguousCommand quotes the trimmed raw line', run: function (t) {
        t.equal(errors.ambiguousCommand('  sh ip in b  '), '% Ambiguous command: "sh ip in b"');
      } },
      { name: 'showNoSubcommands text', run: function (t) { t.equal(errors.showNoSubcommands(), '% Type "show ?" for a list of subcommands'); } }
    ]
  };
});
