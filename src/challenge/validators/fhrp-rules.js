// src/challenge/validators/fhrp-rules.js — VRRP and GLBP outcome rule: the role a router holds in a group. [P4-23]
CT.define('challenge/validators/fhrp-rules', [], function () {
  'use strict';

  return [{
    rule: 'fhrp.state',
    params: { device: 'role', interface: 'string', group: 'int', protocol: 'string', state: 'string' },
    describe: function (p) { return p.device + ' ' + p.interface + ' is ' + p.state + ' in ' + p.protocol.toUpperCase() + ' group ' + p.group; },
    check: function (view, p) {
      var name = view.iface(p.device, p.interface);
      var rec = name && (view.device(p.device).runtime.fhrp || {})[p.protocol + '|' + name + '|' + p.group];
      var state = rec ? rec.state : 'not configured';
      return { pass: state === p.state, detail: 'state is ' + state };
    }
  }];
});