// src/challenge/validators/vlan-rules.js — VLAN database and switch port rules. [P4-04]
CT.define('challenge/validators/vlan-rules', ['model/vlan'], function (vlan) {
  'use strict';
  return [
    {
      rule: 'vlan.exists',
      params: { device: 'role', id: 'int', 'name?': 'string' },
      describe: function (p) { return p.device + ' has VLAN ' + p.id + (p.name ? ' named ' + p.name : ''); },
      check: function (view, p) {
        var d = view.device(p.device);
        var pass = vlan.exists(d, p.id) && (p.name === undefined || vlan.nameOf(d, p.id) === p.name);
        return { pass: pass, detail: pass ? 'VLAN present' : 'VLAN missing or misnamed' };
      }
    },
    {
      // Configured switchport settings; only the named ones are checked. `allowed` is a list such as "1,10".
      rule: 'switchport',
      params: { device: 'role', interface: 'string', 'mode?': 'string', 'accessVlan?': 'int', 'nativeVlan?': 'int', 'allowed?': 'string' },
      describe: function (p) { return p.device + ' ' + p.interface + ' is set up correctly'; },
      check: function (view, p) {
        var cfg = view.config(p.device).interfaces[view.iface(p.device, p.interface)];
        var sp = cfg && cfg.switchport;
        var pass = !!sp &&
          (p.mode === undefined || sp.mode === p.mode) &&
          (p.accessVlan === undefined || sp.accessVlan === p.accessVlan) &&
          (p.nativeVlan === undefined || sp.nativeVlan === p.nativeVlan) &&
          (p.allowed === undefined || vlan.formatList(sp.allowed) === p.allowed);
        return { pass: pass, detail: pass ? 'port matches' : 'check "show running-config interface"' };
      }
    }
  ];
});
