// tests/unit/engine-registry.test.js — command registry build/merge/validation tests. [P1-05]
CT.define('tests/unit/engine-registry.test', ['engine/registry', 'tests/fixtures/mini-registry'], function (registry, fixture) {
  'use strict';

  function findKw(node, text) {
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].kind === 'keyword' && node.children[i].text === text) return node.children[i];
    }
    return null;
  }

  return {
    suite: 'engine-registry',
    env: 'any',
    cases: [
      { name: 'builds a root for every declared mode', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        t.deepEqual(Object.keys(reg.roots).sort(), ['config-if', 'global-config', 'priv-exec', 'user-exec']);
      } },

      { name: '"show ip" is a single shared node under two specs', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        var root = reg.roots['priv-exec'];
        var show = findKw(root, 'show');
        t.ok(show, 'show node exists');
        var ipNodes = show.children.filter(function (c) { return c.kind === 'keyword' && c.text === 'ip'; });
        t.equal(ipNodes.length, 1, 'exactly one "ip" node under "show"');
        var ipChildrenTexts = ipNodes[0].children.map(function (c) { return c.text; }).sort();
        t.deepEqual(ipChildrenTexts, ['interface', 'other']);
      } },

      { name: '"no" and "do" roots exist in config modes', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        t.ok(findKw(reg.roots['global-config'], 'do'), 'do exists in global-config');
        t.ok(findKw(reg.roots['config-if'], 'do'), 'do exists in config-if');
        t.ok(findKw(reg.roots['config-if'], 'no'), 'no exists in config-if');
      } },

      { name: '"do" in global-config shares priv-exec\'s children by reference', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        var doNode = findKw(reg.roots['global-config'], 'do');
        t.equal(doNode.children, reg.roots['priv-exec'].children);
      } },

      { name: 'a missing help entry fails the build', run: function (t) {
        var modes = { 'global-config': { id: 'global-config', level: 'config', helpHeader: 'Configure commands:' } };
        var specs = [{ id: 'broken.hostname', modes: ['global-config'], syntax: 'hostname <word:name>', help: {} }];
        var err = t.throws(function () { registry.build({ specs: specs, modes: modes, paramTypes: fixture.paramTypes() }); }, /RegistryError|Missing help/);
        t.equal(err.message, 'Missing help: global-config › hostname');
      } },

      { name: 'two specs accepting at the same node fails the build', run: function (t) {
        var modes = { 'config-if': { id: 'config-if', level: 'config', helpHeader: 'Interface configuration commands:' } };
        var specs = [
          { id: 'if.shutdown.a', modes: ['config-if'], syntax: 'shutdown', help: { shutdown: 'Shutdown the selected interface' } },
          { id: 'if.shutdown.b', modes: ['config-if'], syntax: 'shutdown', help: { shutdown: 'Shutdown the selected interface' } }
        ];
        var err = t.throws(function () { registry.build({ specs: specs, modes: modes, paramTypes: fixture.paramTypes() }); });
        t.equal(err.message, 'Duplicate command: config-if › shutdown');
      } },

      { name: 'an unknown param type fails the build', run: function (t) {
        var modes = { 'config-if': { id: 'config-if', level: 'config', helpHeader: 'Interface configuration commands:' } };
        var specs = [{ id: 'if.v6', modes: ['config-if'], syntax: 'ipv6 address <ipv6:addr>', help: { ipv6: 'x', address: 'y' } }];
        var err = t.throws(function () { registry.build({ specs: specs, modes: modes, paramTypes: fixture.paramTypes() }); });
        t.equal(err.message, 'Unknown param type: ipv6');
      } },

      { name: 'an unknown mode fails the build', run: function (t) {
        var modes = { 'global-config': { id: 'global-config', level: 'config', helpHeader: 'Configure commands:' } };
        var specs = [{ id: 'weird.cmd', modes: ['config-foo'], syntax: 'foo', help: { foo: 'x' } }];
        var err = t.throws(function () { registry.build({ specs: specs, modes: modes, paramTypes: fixture.paramTypes() }); });
        t.equal(err.message, 'Unknown mode: config-foo');
      } },

      { name: 'the "no" form is reachable and marked negated', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        var noNode = findKw(reg.roots['config-if'], 'no');
        var shutdownUnderNo = findKw(noNode, 'shutdown');
        t.ok(shutdownUnderNo, 'no shutdown is reachable');
        t.equal(shutdownUnderNo.accepts[0].negated, true);
      } },

      { name: 'a speed group keyword binds to the group name', run: function (t) {
        var reg = registry.build({ specs: fixture.specs(), modes: fixture.modes(), paramTypes: fixture.paramTypes() });
        var speedNode = findKw(reg.roots['config-if'], 'speed');
        var kw100 = findKw(speedNode, '100');
        t.ok(kw100, '"100" keyword exists under speed');
        t.equal(kw100.groupBinding, 'speed');
      } }
    ]
  };
});
