// tests/unit/engine-help.test.js — '?' help derivation tests (full/next-token/partial-word). [P1-07]
CT.define('tests/unit/engine-help.test', ['engine/help', 'engine/registry', 'engine/tokenizer', 'tests/fixtures/mini-registry'], function (help, registry, tokenizer, fixture) {
  'use strict';

  function env() {
    var modes = fixture.modes();
    var reg = registry.build({ specs: fixture.specs(), modes: modes, paramTypes: fixture.paramTypes() });
    return { roots: reg.roots, modes: modes, paramTypes: fixture.paramTypes() };
  }

  function priorTokens(line) { return tokenizer.tokenize(line).tokens; }

  return {
    suite: 'engine-help',
    env: 'any',
    cases: [
      { name: 'next-token list for "show " is sorted and has no <cr>', run: function (t) {
        var r = help.nextTokenList(env(), 'priv-exec', priorTokens('show'));
        t.ok(!r.error);
        var labels = r.lines.map(function (l) { return l.trim().split(/\s{2,}/)[0]; });
        t.deepEqual(labels, ['interfaces', 'ip', 'version']);
      } },
      { name: 'next-token list for "ip address " lists only A.B.C.D (no dhcp in this fixture)', run: function (t) {
        var r = help.nextTokenList(env(), 'config-if', priorTokens('ip address'));
        t.deepEqual(r.lines, ['  A.B.C.D  IP address']);
      } },
      { name: 'next-token list for "show version " includes "|  Output modifiers" and "<cr>" last', run: function (t) {
        var r = help.nextTokenList(env(), 'priv-exec', priorTokens('show version'));
        t.equal(r.lines[r.lines.length - 1], '  <cr>');
        t.ok(r.lines.some(function (l) { return /^\s*\|\s+Output modifiers$/.test(l); }));
      } },
      { name: 'full list for user-exec starts with "Exec commands:" and excludes priv-only commands', run: function (t) {
        var lines = help.fullList(env(), 'user-exec');
        t.equal(lines[0], 'Exec commands:');
        t.ok(!lines.some(function (l) { return /configure/.test(l); }), 'configure must not be listed in user-exec');
        t.ok(lines.some(function (l) { return /^\s*show\s/.test(l); }));
      } },
      { name: 'full list for priv-exec includes the priv-only "configure" command', run: function (t) {
        var lines = help.fullList(env(), 'priv-exec');
        t.ok(lines.some(function (l) { return /^\s*configure\s/.test(l); }));
      } },
      { name: 'partial word "sh" lists only "show"', run: function (t) {
        var r = help.partialWordList(env(), 'priv-exec', [], 'sh');
        t.deepEqual(r.lines, ['show  ']);
      } },
      { name: 'partial word with no matches is unrecognized', run: function (t) {
        var r = help.partialWordList(env(), 'priv-exec', [], 'xyz');
        t.equal(r.error, 'unrecognized');
      } }
    ]
  };
});
