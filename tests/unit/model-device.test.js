// tests/unit/model-device.test.js — device creation tests. [P1-04]
CT.define('tests/unit/model-device.test', ['model/device', 'devices/cisco-2911'], function (device, r2911) {
  'use strict';
  return {
    suite: 'model-device',
    env: 'any',
    cases: [
      { name: 'create() sets id/role/model and a default running tree', run: function (t) {
        var d = device.create(r2911, 'dev-x', 'X');
        t.equal(d.id, 'dev-x');
        t.equal(d.role, 'X');
        t.equal(d.model, 'cisco-2911');
        t.equal(d.running.hostname, 'Router');
        t.equal(d.startupText, null);
      } },
      { name: 'listInterfaces matches the profile', run: function (t) {
        var d = device.create(r2911, 'dev-x', 'X');
        t.deepEqual(device.listInterfaces(d), ['GigabitEthernet0/0', 'GigabitEthernet0/1', 'GigabitEthernet0/2', 'Vlan1']);
      } },
      { name: 'the profile carries its running-config template, show version text and boot text', run: function (t) {
        t.ok(Array.isArray(r2911.runningTemplate) && r2911.runningTemplate.length > 10);
        t.equal(r2911.runningTemplate[0], '!');
        t.equal(r2911.runningTemplate[r2911.runningTemplate.length - 1], 'end');
        t.ok(r2911.runningTemplate.indexOf('{{hostname}}') !== -1);
        t.ok(r2911.runningTemplate.indexOf('{{interfaces}}') !== -1);
        t.ok(Array.isArray(r2911.showVersion) && r2911.showVersion.indexOf('{{hostname}} uptime is {{uptime}}') !== -1);
        t.ok(Array.isArray(r2911.bootText) && r2911.bootText.length > 5);
      } }
    ]
  };
});
