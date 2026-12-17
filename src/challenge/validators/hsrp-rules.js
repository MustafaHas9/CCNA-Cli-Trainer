// src/challenge/validators/hsrp-rules.js — HSRP outcome rule: the role a router holds in a group. [P4-14]
CT.define('challenge/validators/hsrp-rules', [], function () {
  'use strict';

  return [{
    rule: 'hsrp.state',
    params: { device: 'role', interface: 'string', group: 'int', state: 'string' },
    describe: function (p) { return p.device + ' ' + p.interface + ' is ' + p.state + ' in HSRP group ' + p.group; },
    check: function (view, p) {
      var name = view.iface(p.device, p.interface);
      var rec = name && (view.device(p.device).runtime.hsrp || {})[name + '|' + p.group];
      var state = rec ? rec.state : 'not configured';
      return { pass: state === p.state, detail: 'state is ' + state };
    }
  }];
});