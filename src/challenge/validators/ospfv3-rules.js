// src/challenge/validators/ospfv3-rules.js — OSPFv3 and learned IPv6 route outcome rules. [P4-16]
CT.define('challenge/validators/ospfv3-rules', ['util/ipv6'], function (v6) {
  'use strict';

  return [
    {
      rule: 'ospfv3.neighbor',
      params: { device: 'role', neighbor: 'string', 'state?': 'string' },
      describe: function (p) { return p.device + ' has OSPFv3 neighbour ' + p.neighbor + ' in state ' + (p.state || 'FULL'); },
      check: function (view, p) {
        var info = view.ospfv3(p.device);
        var hit = info && info.neighbors.filter(function (n) { return n.rid === p.neighbor && n.state === (p.state || 'FULL'); }).length > 0;
        return { pass: !!hit, detail: hit ? 'neighbour up' : 'no such neighbour' };
      }
    },
    {
      rule: 'ospfv3.routerId',
      params: { device: 'role', id: 'ip' },
      describe: function (p) { return p.device + ' uses OSPFv3 router ID ' + p.id; },
      check: function (view, p) {
        var info = view.ospfv3(p.device);
        return { pass: !!info && info.rid === p.id, detail: info ? 'router ID is ' + info.rid : 'OSPFv3 is not running' };
      }
    },
    {
      // A route in the IPv6 routing table: code 'O' (default), optionally through a given next hop (any address form).
      rule: 'ipv6.route.learned',
      params: { device: 'role', prefix: 'string', 'via?': 'string', 'code?': 'string' },
      describe: function (p) { return p.device + ' has a ' + (p.code || 'O') + ' route to ' + p.prefix + (p.via ? ' via ' + p.via : ''); },
      check: function (view, p) {
        var want = v6.parsePrefix(p.prefix);
        var via = p.via ? v6.parse(p.via) : null;
        var hit = view.ipv6Table(p.device).some(function (r) {
          return (p.code === 'OI' ? r.code === 'O' && r.ia : p.code === 'OE2' ? r.code === 'O' && r.ext === 'E2' : r.code === (p.code || 'O')) && r.len === want.len && v6.equal(r.prefix, want.addr) && (!via || (r.via && v6.equal(r.via, via)));
        });
        return { pass: hit, detail: hit ? 'route present' : 'no such route' };
      }
    }
  ];
});