// tests/unit/engine-running-config.test.js — running-config template filling, block/separator
// rules and byte counting, against fake render hooks (not the real profile). [P1-10]
CT.define('tests/unit/engine-running-config.test', ['engine/running-config'], function (runningConfig) {
  'use strict';

  function fakeProfile() {
    return {
      runningTemplate: ['!', '{{hostname}}', '!', '{{interfaces}}', '{{lines}}', 'end'],
      interfaceTypes: [{ type: 'Eth', short: 'Eth', slots: [{ slot: 0, ports: [0, 1] }], kind: 'routed' }],
      lineBlocks: ['con 0', 'vty 0 4']
    };
  }

  function fakeTree() {
    return { hostname: 'X', interfaces: { 'Eth0/0': {}, 'Eth0/1': {} }, lines: { 'con 0': {}, 'vty 0 4': {} } };
  }

  function hostnameHook() {
    return { render: { section: 'hostname', order: 0, lines: function (tree) { return ['hostname ' + tree.hostname]; } } };
  }

  return {
    suite: 'engine-running-config',
    env: 'any',
    cases: [
      { name: 'a literal template line is kept verbatim', run: function (t) {
        var body = runningConfig.renderBody(fakeProfile(), fakeTree(), [hostnameHook()]);
        t.equal(body[0], '!');
        t.equal(body[body.length - 1], 'end');
      } },

      { name: 'a flat placeholder is filled from its render hook, in order', run: function (t) {
        var specs = [
          hostnameHook(),
          { render: { section: 'hostname', order: -1, lines: function () { return ['! first']; } } }
        ];
        var body = runningConfig.renderBody(fakeProfile(), fakeTree(), specs);
        t.deepEqual(body.slice(0, 3), ['!', '! first', 'hostname X']);
      } },

      { name: 'an empty flat placeholder result removes the line entirely', run: function (t) {
        var flatOnlyProfile = { runningTemplate: ['!', '{{hostname}}', '!', 'end'], interfaceTypes: [], lineBlocks: [] };
        var body = runningConfig.renderBody(flatOnlyProfile, fakeTree(), []);
        t.deepEqual(body, ['!', '!', 'end']);
      } },

      { name: 'interface blocks: header, per-interface hooks by order, then "!" after every block', run: function (t) {
        var specs = [
          hostnameHook(),
          { render: { section: 'interface', order: 20, lines: function (ifc, name) { return name === 'Eth0/0' ? [' shutdown'] : []; } } },
          { render: { section: 'interface', order: 10, lines: function (ifc, name) { return name === 'Eth0/0' ? [' description d'] : []; } } }
        ];
        var body = runningConfig.renderBody(fakeProfile(), fakeTree(), specs);
        t.deepEqual(body, [
          '!', 'hostname X', '!',
          'interface Eth0/0', ' description d', ' shutdown', '!',
          'interface Eth0/1', '!',
          'line con 0', '!', 'line vty 0 4',
          'end'
        ]);
      } },

      { name: 'line blocks: "!" between different line types, none within or after the last', run: function (t) {
        var specs = [
          hostnameHook(),
          { render: { section: 'line', order: 10, lines: function (lineNode, key) { return key === 'con 0' ? [' password p'] : []; } } }
        ];
        var body = runningConfig.renderBody(fakeProfile(), fakeTree(), specs);
        t.deepEqual(body, [
          '!', 'hostname X', '!',
          'interface Eth0/0', '!',
          'interface Eth0/1', '!',
          'line con 0', ' password p', '!', 'line vty 0 4',
          'end'
        ]);
      } },

      { name: 'byteCount sums every line length plus one newline each', run: function (t) {
        t.equal(runningConfig.byteCount(['ab', 'cde']), 2 + 1 + 3 + 1);
        t.equal(runningConfig.byteCount([]), 0);
      } },

      { name: 'render() wraps the body with the "Building configuration..." header and a trailing blank line', run: function (t) {
        var lines = runningConfig.render(fakeProfile(), fakeTree(), [hostnameHook()]);
        t.equal(lines[0], 'Building configuration...');
        t.equal(lines[1], '');
        t.match(lines[2], /^Current configuration : \d+ bytes$/);
        t.equal(lines[lines.length - 2], 'end');
        t.equal(lines[lines.length - 1], '');
      } }
    ]
  };
});
