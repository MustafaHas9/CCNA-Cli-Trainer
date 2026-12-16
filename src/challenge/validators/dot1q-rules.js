// src/challenge/validators/dot1q-rules.js — router subinterface rules. [P4-05]
CT.define('challenge/validators/dot1q-rules', [], function () {
  'use strict';
  return [
    {
      rule: 'subif',
      params: { device: 'role', interface: 'string', vlan: 'int', ip: 'ip' },
      describe: function (p) { return p.device + ' ' + p.interface + ' routes VLAN ' + p.vlan + ' with address ' + p.ip; },
      check: function (view, p) {
        var cfg = view.config(p.device).interfaces[view.iface(p.device, p.interface)];
        var pass = !!(cfg && cfg.encapsulation && cfg.encapsulation.vlan === p.vlan && cfg.ip && cfg.ip.address === p.ip);
        return { pass: pass, detail: pass ? 'subinterface matches' : 'check the encapsulation and address' };
      }
    }
  ];
});
