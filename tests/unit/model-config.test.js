// tests/unit/model-config.test.js — default config tree generation tests. [P1-04]
CT.define('tests/unit/model-config.test', ['model/config', 'devices/cisco-2911'], function (config, r2911) {
  'use strict';
  return {
    suite: 'model-config',
    env: 'any',
    cases: [
      { name: 'listInterfaceNames follows profile order: physical then virtual', run: function (t) {
        t.deepEqual(config.listInterfaceNames(r2911), ['GigabitEthernet0/0', 'GigabitEthernet0/1', 'GigabitEthernet0/2', 'Vlan1']);
      } },
      { name: 'default tree has the expected hostname and interface defaults', run: function (t) {
        var tree = config.createDefaultTree(r2911);
        t.equal(tree.hostname, 'Router');
        t.deepEqual(tree.interfaces['GigabitEthernet0/0'], {
          shutdown: true, description: null, ip: null, speed: 'auto', duplex: 'auto', cdp: true, lldp: { transmit: true, receive: true },
          ospf: { cost: null, priority: 1, hello: null, dead: null, network: null, area: null, pid: null },
          accessGroup: { in: null, out: null }, nat: null, dhcp: { client: false, helpers: [] }, hsrp: { version: 1, groups: {} }, vrrp: { groups: {} }, glbp: { groups: {} }, ipv6: { enabled: false, addresses: [], autoconfig: false }, ospf3: { pid: null, area: null, cost: null, priority: 1, hello: null, dead: null, network: null }, servicePolicy: { input: null, output: null }, bandwidth: null, delay: null
        });
        t.equal(tree.interfaces.Vlan1.shutdown, true);
      } },
      { name: 'default line blocks exist with vty 0 4 login true', run: function (t) {
        var tree = config.createDefaultTree(r2911);
        t.deepEqual(Object.keys(tree.lines).sort(), ['aux 0', 'con 0', 'vty 0 4']);
        t.equal(tree.lines['vty 0 4'].login, true);
        t.equal(tree.lines['con 0'].login, false);
      } }
    ]
  };
});
