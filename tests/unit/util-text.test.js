// tests/unit/util-text.test.js — text padding and column layout tests. [P1-03]
CT.define('tests/unit/util-text.test', ['util/text'], function (text) {
  'use strict';
  return {
    suite: 'util-text',
    env: 'any',
    cases: [
      { name: 'padRight pads with trailing spaces', run: function (t) { t.equal(text.padRight('ab', 5), 'ab   '); } },
      { name: 'padLeft pads with leading spaces', run: function (t) { t.equal(text.padLeft('ab', 5), '   ab'); } },
      { name: 'padRight does not truncate a longer string', run: function (t) { t.equal(text.padRight('abcdef', 3), 'abcdef'); } },
      { name: 'columns concatenates padded cells', run: function (t) { t.equal(text.columns(['a', 'b'], [3, 3]), 'a  b  '); } },
      { name: 'trimRight removes only trailing whitespace', run: function (t) { t.equal(text.trimRight('  ab  '), '  ab'); } },
      { name: 'joinWrapped wraps at the given width', run: function (t) {
        var lines = text.joinWrapped(['aaaa  ', 'bbbb  ', 'cccc  '], 10);
        t.ok(lines.length >= 2, 'expected at least 2 lines');
        lines.forEach(function (l) { t.ok(l.length <= 10 || l.trim().length <= 6, 'line should not exceed width by much'); });
      } }
    ]
  };
});
