// tests/unit/engine-complete.test.js — Tab completion tests. [P1-07]
CT.define('tests/unit/engine-complete.test', [
  'engine/complete', 'engine/registry', 'tests/fixtures/mini-registry',
  'paramtypes/interface', 'devices/cisco-2911'
], function (complete, registry, fixture, interfaceType, r2911) {
  'use strict';

  function env() {
    var modes = fixture.modes();
    var reg = registry.build({ specs: fixture.specs(), modes: modes, paramTypes: fixture.paramTypes() });
    return { roots: reg.roots, modes: modes, paramTypes: fixture.paramTypes() };
  }

  function ifaceEnv() {
    var modes = { 'global-config': { id: 'global-config', level: 'config', helpHeader: 'Configure commands:' } };
    var paramTypes = { interface: interfaceType };
    var specs = [{ id: 'global.interface.real', modes: ['global-config'], syntax: 'interface <interface:if>',
      help: { interface: 'Select an interface to configure', '<interface:if>': 'Interface name' } }];
    var reg = registry.build({ specs: specs, modes: modes, paramTypes: paramTypes });
    return { roots: reg.roots, modes: modes, paramTypes: paramTypes, profile: r2911 };
  }

  return {
    suite: 'engine-complete',
    env: 'any',
    cases: [
      { name: '"sh" completes to "show "', run: function (t) {
        t.equal(complete.complete(env(), 'priv-exec', 'sh'), 'show ');
      } },
      { name: '"show ip int" completes to "show ip interface "', run: function (t) {
        t.equal(complete.complete(env(), 'priv-exec', 'show ip int'), 'show ip interface ');
      } },
      { name: '"s" is ambiguous between show/ssh: no completion (bell)', run: function (t) {
        t.equal(complete.complete(env(), 'priv-exec', 's'), null);
      } },
      { name: 'an already-complete unique keyword still gets a trailing space', run: function (t) {
        t.equal(complete.complete(env(), 'priv-exec', 'show'), 'show ');
      } },
      { name: 'completing with a trailing space already present does nothing', run: function (t) {
        t.equal(complete.complete(env(), 'priv-exec', 'show '), null);
      } },
      { name: '"int g" completes the interface TYPE with no trailing space', run: function (t) {
        t.equal(complete.complete(ifaceEnv(), 'global-config', 'int g'), 'int GigabitEthernet');
      } }
    ]
  };
});
