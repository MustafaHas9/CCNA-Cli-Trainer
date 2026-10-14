// tests/unit/engine-tokenizer.test.js — tokenizer tests (columns, pipes, comments, leading spaces). [P1-06]
CT.define('tests/unit/engine-tokenizer.test', ['engine/tokenizer'], function (tokenizer) {
  'use strict';
  return {
    suite: 'engine-tokenizer',
    env: 'any',
    cases: [
      { name: 'splits on whitespace and records start columns', run: function (t) {
        var r = tokenizer.tokenize('show ip interface brief');
        t.deepEqual(r.tokens.map(function (x) { return [x.text, x.start]; }), [
          ['show', 0], ['ip', 5], ['interface', 8], ['brief', 18]
        ]);
        t.equal(r.pipe, null);
        t.equal(r.comment, false);
      } },
      { name: 'ignores leading spaces', run: function (t) {
        var r = tokenizer.tokenize('   hostname R1');
        t.deepEqual(r.tokens.map(function (x) { return x.text; }), ['hostname', 'R1']);
        t.equal(r.tokens[0].start, 3);
      } },
      { name: 'a line starting with ! is a comment', run: function (t) {
        var r = tokenizer.tokenize('! this is a comment');
        t.equal(r.comment, true);
        t.deepEqual(r.tokens, []);
      } },
      { name: 'splits off a pipe modifier and pattern', run: function (t) {
        var r = tokenizer.tokenize('show running-config | include hostname');
        t.deepEqual(r.tokens.map(function (x) { return x.text; }), ['show', 'running-config']);
        t.equal(r.pipe.modifier, 'include');
        t.equal(r.pipe.pattern, 'hostname');
      } },
      { name: 'pipe pattern preserves internal spacing', run: function (t) {
        var r = tokenizer.tokenize('show version | include Cisco IOS');
        t.equal(r.pipe.pattern, 'Cisco IOS');
      } }
    ]
  };
});
