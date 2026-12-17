// src/challenge/validators/stp-rules.js — spanning tree outcome rules. [P4-06]
CT.define('challenge/validators/stp-rules', [], function () {
  'use strict';
  return [
    {
      rule: 'stp.root',
      params: { device: 'role', vlan: 'int' },
      describe: function (p) { return p.device + ' is the root bridge for VLAN ' + p.vlan; },
      check: function (view, p) {
        var tree = view.stp(p.device, p.vlan);
        var pass = !!(tree && tree.isRoot);
        return { pass: pass, detail: pass ? 'it is the root' : 'another switch is the root' };
      }
    },
    {
      // The role a port ends up with: "Root", "Desg" or "Altn".
      rule: 'stp.role',
      params: { device: 'role', interface: 'string', vlan: 'int', role: 'string' },
      describe: function (p) { return p.device + ' ' + p.interface + ' has the ' + p.role + ' role in VLAN ' + p.vlan; },
      check: function (view, p) {
        var tree = view.stp(p.device, p.vlan);
        var name = view.iface(p.device, p.interface);
        var port = tree && tree.ports.filter(function (e) { return e.name === name; })[0];
        return { pass: !!port && port.role === p.role, detail: port ? 'role is ' + port.role : 'port is not in the tree' };
      }
    }
  ];
});
