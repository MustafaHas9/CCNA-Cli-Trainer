// tests/unit/engine-syntax.test.js — syntax DSL compiler tests. [P1-05]
CT.define('tests/unit/engine-syntax.test', ['engine/syntax'], function (syntax) {
  'use strict';
  return {
    suite: 'engine-syntax',
    env: 'any',
    cases: [
      { name: 'compiles a sequence of keywords and params with a trailing optional', run: function (t) {
        var nodes = syntax.compile('ip address <ipv4:ip> <ipv4:mask> [secondary]');
        t.equal(nodes.length, 5);
        t.deepEqual(nodes[0], { kind: 'keyword', text: 'ip' });
        t.deepEqual(nodes[1], { kind: 'keyword', text: 'address' });
        t.deepEqual(nodes[2], { kind: 'param', type: 'ipv4', arg: null, name: 'ip' });
        t.deepEqual(nodes[3], { kind: 'param', type: 'ipv4', arg: null, name: 'mask' });
        t.equal(nodes[4].kind, 'optional');
        t.deepEqual(nodes[4].children, [{ kind: 'keyword', text: 'secondary' }]);
      } },
      { name: 'compiles a named alternation group', run: function (t) {
        var nodes = syntax.compile('speed {10|100|1000|auto}:speed');
        t.equal(nodes.length, 2);
        t.deepEqual(nodes[0], { kind: 'keyword', text: 'speed' });
        t.equal(nodes[1].kind, 'group');
        t.equal(nodes[1].name, 'speed');
        t.deepEqual(nodes[1].alternatives, [
          [{ kind: 'keyword', text: '10' }],
          [{ kind: 'keyword', text: '100' }],
          [{ kind: 'keyword', text: '1000' }],
          [{ kind: 'keyword', text: 'auto' }]
        ]);
      } },
      { name: 'compiles a parameter with an arg', run: function (t) {
        var nodes = syntax.compile('terminal length <number(0-512):len>');
        t.deepEqual(nodes[2], { kind: 'param', type: 'number', arg: '0-512', name: 'len' });
      } },
      { name: 'a malformed parameter throws SyntaxDslError with a column', run: function (t) {
        var err = t.throws(function () { syntax.compile('ip <ipv4'); }, /SyntaxDslError|malformed parameter/);
        t.ok(typeof err.column === 'number');
      } },
      { name: 'an unterminated group throws', run: function (t) {
        t.throws(function () { syntax.compile('speed {10|100'); });
      } },
      { name: 'an unterminated optional throws', run: function (t) {
        t.throws(function () { syntax.compile('description [<line:text>'); });
      } }
    ]
  };
});
