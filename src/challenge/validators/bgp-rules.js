// src/challenge/validators/bgp-rules.js - BGP session and path rules. [P4-34]
CT.define('challenge/validators/bgp-rules', [], function () {
  'use strict';

  return [
    {
      rule: 'bgp.neighbor',
      params: { device: 'role', neighbor: 'ip', 'state?': 'string' },
      describe: function (p) { return p.device + ' BGP neighbour ' + p.neighbor + ' is ' + (p.state || 'Established'); },
      check: function (v, p) {
        var info = v.bgp(p.device);
        var n = info && info.neighbors.filter(function (x) { return x.ip === p.neighbor; })[0];
        var want = p.state || 'Established';
        return { pass: !!n && n.state === want, detail: n ? 'state ' + n.state : 'no such neighbour configured' };
      }
    },
    {
      rule: 'bgp.path',
      params: { device: 'role', network: 'ip', mask: 'ip', 'asPath?': 'strings' },
      describe: function (p) { return p.device + ' has a BGP path to ' + p.network + (p.asPath ? ' through AS ' + p.asPath.join(' ') : ''); },
      check: function (v, p) {
        var info = v.bgp(p.device);
        var hit = !!info && info.table.some(function (r) { return r.best && r.network === p.network && r.mask === p.mask && (!p.asPath || r.asPath.join(' ') === p.asPath.join(' ')); });
        return { pass: hit, detail: hit ? 'path present' : 'no such best path' };
      }
    }
  ];
});