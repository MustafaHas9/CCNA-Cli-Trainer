// src/challenge/validators/vtp-rules.js — VTP mode, domain and password rules. [P4-18]
CT.define('challenge/validators/vtp-rules', ['model/vtp'], function (vtp) {
  'use strict';

  function field(rule, key, describe) {
    var params = { device: 'role' };
    params[key] = 'string';
    return {
      rule: rule,
      params: params,
      describe: function (p) { return p.device + ' ' + describe + ' ' + p[key]; },
      check: function (view, p) {
        var s = vtp.state(view.device(p.device));
        return { pass: s[key] === p[key], detail: describe + ' is ' + (s[key] === null ? 'not set' : s[key]) };
      }
    };
  }

  return [
    field('vtp.mode', 'mode', 'is in VTP mode'),
    field('vtp.domain', 'domain', 'is in VTP domain'),
    field('vtp.password', 'password', 'uses VTP password')
  ];
});