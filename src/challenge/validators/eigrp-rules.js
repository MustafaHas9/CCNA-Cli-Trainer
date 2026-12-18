// src/challenge/validators/eigrp-rules.js - EIGRP neighbour and process rules. [P4-33]
CT.define('challenge/validators/eigrp-rules', [], function () {
  'use strict';

  function view(v, role) { return v.eigrp ? v.eigrp(role) : null; }

  return [
    {
      rule: 'eigrp.neighbor',
      params: { device: 'role', neighbor: 'ip' },
      describe: function (p) { return p.device + ' has EIGRP neighbour ' + p.neighbor; },
      check: function (v, p) {
        var info = view(v, p.device);
        var hit = !!info && info.neighbors.some(function (n) { return n.address === p.neighbor; });
        return { pass: hit, detail: hit ? 'neighbour up' : 'no such neighbour' };
      }
    },
    {
      rule: 'eigrp.as',
      params: { device: 'role', as: 'int' },
      describe: function (p) { return p.device + ' runs EIGRP AS ' + p.as; },
      check: function (v, p) {
        var cfg = v.config(p.device).eigrp;
        return { pass: !!cfg && cfg.as === p.as, detail: cfg ? 'AS ' + cfg.as : 'EIGRP is not configured' };
      }
    }
  ];
});