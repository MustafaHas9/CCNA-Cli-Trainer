// src/challenge/validators/channel-rules.js — EtherChannel outcome rule. [P4-07]
CT.define('challenge/validators/channel-rules', [], function () {
  'use strict';
  return [
    {
      // Group N exists on the device with at least `bundled` member ports actually bundled (default 1).
      rule: 'etherchannel',
      params: { device: 'role', group: 'int', 'bundled?': 'int' },
      describe: function (p) { return p.device + ' has ' + (p.bundled || 1) + ' port(s) bundled in Port-channel ' + p.group; },
      check: function (view, p) {
        var g = view.etherchannel(p.device).groups[p.group];
        var n = g ? g.bundled.length : 0;
        var pass = n >= (p.bundled || 1);
        return { pass: pass, detail: n + ' port(s) bundled' };
      }
    }
  ];
});
