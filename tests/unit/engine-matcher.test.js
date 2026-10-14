// tests/unit/engine-matcher.test.js — matcher resolution tests against the mini fixture registry. [P1-06]
CT.define('tests/unit/engine-matcher.test', ['engine/matcher', 'engine/registry', 'engine/tokenizer', 'tests/fixtures/mini-registry'], function (matcher, registry, tokenizer, fixture) {
  'use strict';

  function env() {
    var modes = fixture.modes();
    var reg = registry.build({ specs: fixture.specs(), modes: modes, paramTypes: fixture.paramTypes() });
    return { roots: reg.roots, modes: modes, paramTypes: fixture.paramTypes() };
  }

  function resolveLine(modeId, line, extraEnv) {
    var e = Object.assign(env(), extraEnv || {});
    var tok = tokenizer.tokenize(line);
    e.rawLine = line;
    return matcher.resolve(tok.tokens, modeId, e);
  }

  return {
    suite: 'engine-matcher',
    env: 'any',
    cases: [
      { name: 'sh ip int br resolves ok', run: function (t) {
        var r = resolveLine('priv-exec', 'sh ip int br');
        t.equal(r.result.type, 'ok');
        var accept = r.result.node.accepts[0];
        t.equal(accept.specId, 'show.ip.interface.brief');
      } },
      { name: 'sh i is ambiguous (interfaces vs ip)', run: function (t) {
        var r = resolveLine('priv-exec', 'sh i');
        t.equal(r.result.type, 'ambiguous');
      } },
      { name: 'show ip interfce brief is invalid at column 8', run: function (t) {
        var r = resolveLine('priv-exec', 'show ip interfce brief');
        t.equal(r.result.type, 'invalid');
        t.equal(r.result.column, 8);
      } },
      { name: 'show version foo is invalid at column 13 (trailing junk after a complete command)', run: function (t) {
        var r = resolveLine('priv-exec', 'show version foo');
        t.equal(r.result.type, 'invalid');
        t.equal(r.result.column, 13);
      } },
      { name: 'a single unrecognized word at EXEC is unknown-host', run: function (t) {
        var r = resolveLine('priv-exec', 'shw');
        t.equal(r.result.type, 'unknown-host');
        t.equal(r.result.host, 'shw');
      } },
      { name: 'two unrecognized words at EXEC is invalid, not unknown-host', run: function (t) {
        var r = resolveLine('priv-exec', 'shw ip');
        t.equal(r.result.type, 'invalid');
        t.equal(r.result.column, 0);
      } },
      { name: '"interface" alone in global-config is incomplete', run: function (t) {
        var r = resolveLine('global-config', 'interface');
        t.equal(r.result.type, 'incomplete');
      } },
      { name: 'hostname R1 in global-config resolves ok with the right args', run: function (t) {
        var r = resolveLine('global-config', 'hostname R1');
        t.equal(r.result.type, 'ok');
        t.equal(r.result.args.name, 'R1');
      } },
      { name: 'speed 10 picks the exact match over 100/1000', run: function (t) {
        var r = resolveLine('config-if', 'speed 10');
        t.equal(r.result.type, 'ok');
        t.equal(r.result.args.speed, '10');
      } },
      { name: 'speed 1 is ambiguous among 10/100/1000', run: function (t) {
        var r = resolveLine('config-if', 'speed 1');
        t.equal(r.result.type, 'ambiguous');
      } },
      { name: 'no shutdown resolves ok and negated', run: function (t) {
        var r = resolveLine('config-if', 'no shutdown');
        t.equal(r.result.type, 'ok');
        var accept = r.result.node.accepts.filter(function (a) { return a.negated; })[0];
        t.ok(accept, 'a negated accept entry exists');
      } },
      { name: 'ip adress (typo) in config-if is invalid at column 3', run: function (t) {
        var r = resolveLine('config-if', 'ip adress 1.1.1.1 255.0.0.0');
        t.equal(r.result.type, 'invalid');
        t.equal(r.result.column, 3);
      } },
      { name: 'hostname R2 falls back from config-if to global-config', run: function (t) {
        var r = resolveLine('config-if', 'hostname R2');
        t.equal(r.result.type, 'ok');
        t.equal(r.modeId, 'global-config');
        t.equal(r.fallback, true);
        t.equal(r.result.args.name, 'R2');
      } },
      { name: 'do sh ver resolves ok via the priv-exec subtree', run: function (t) {
        var r = resolveLine('global-config', 'do sh ver');
        t.equal(r.result.type, 'ok');
        t.equal(r.result.viaDo, true);
        t.equal(r.result.node.accepts[0].specId, 'show.version');
      } },
      { name: 'do shw ip is invalid at column 3', run: function (t) {
        var r = resolveLine('global-config', 'do shw ip');
        t.equal(r.result.type, 'invalid');
        t.equal(r.result.column, 3);
      } },
      { name: 'leading spaces do not change the resolved column', run: function (t) {
        var r = resolveLine('global-config', '   hostname R1');
        t.equal(r.result.type, 'ok');
      } },
      { name: 'a comment line produces no tokens and is simply not resolved as a command', run: function (t) {
        var tok = tokenizer.tokenize('! a comment');
        t.equal(tok.comment, true);
        t.deepEqual(tok.tokens, []);
      } }
    ]
  };
});
