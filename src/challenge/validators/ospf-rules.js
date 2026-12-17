// src/challenge/validators/ospf-rules.js — OSPF and learned-route outcome rules. [P4-08]
CT.define('challenge/validators/ospf-rules', [], function () {
  'use strict';

  return [
    {
      rule: 'ospf.neighbor',
      params: { device: 'role', neighbor: 'string', 'state?': 'string' },
      describe: function (p) { return p.device + ' has OSPF neighbour ' + p.neighbor + ' in state ' + (p.state || 'FULL'); },
      check: function (view, p) {
        var info = view.ospf(p.device);
        var hit = info && info.neighbors.filter(function (n) { return n.rid === p.neighbor && n.state === (p.state || 'FULL'); }).length > 0;
        return { pass: !!hit, detail: hit ? 'neighbour up' : 'no such neighbour' };
      }
    },
    {
      rule: 'ospf.routerId',
      params: { device: 'role', id: 'ip' },
      describe: function (p) { return p.device + ' uses OSPF router ID ' + p.id; },
      check: function (view, p) {
        var info = view.ospf(p.device);
        return { pass: !!info && info.rid === p.id, detail: info ? 'router ID is ' + info.rid : 'OSPF is not running' };
      }
    },
    {
      // The state OSPF settled on for an interface: DR, BDR, DROTHER, P2P.
      rule: 'ospf.state',
      params: { device: 'role', interface: 'string', state: 'string' },
      describe: function (p) { return p.device + ' ' + p.interface + ' is ' + p.state + ' in OSPF'; },
      check: function (view, p) {
        var info = view.ospf(p.device);
        var name = view.iface(p.device, p.interface);
        var port = info && info.ifaces.filter(function (i) { return i.name === name; })[0];
        return { pass: !!port && port.state === p.state, detail: port ? 'state is ' + port.state : 'interface does not run OSPF' };
      }
    },
    {
      // A route in the routing table: code 'O' (default; also 'O IA' and 'O E2'), optionally through a given next hop.
      rule: 'route.learned',
      params: { device: 'role', network: 'ip', mask: 'ip', 'via?': 'ip', 'code?': 'string' },
      describe: function (p) { return p.device + ' has a ' + (p.code || 'O') + ' route to ' + p.network + ' ' + p.mask + (p.via ? ' via ' + p.via : ''); },
      check: function (view, p) {
        var hit = view.routes(p.device).some(function (r) {
          return (p.code === 'O IA' ? r.code === 'O' && r.ia : p.code === 'O E2' ? r.code === 'O' && r.ext === 'E2' : p.code === 'O N2' ? r.code === 'O' && r.ext === 'N2' : r.code === (p.code || 'O')) && r.network === p.network && r.mask === p.mask && (p.via === undefined || r.nextHop === p.via);
        });
        return { pass: hit, detail: hit ? 'route present' : 'no such route' };
      }
    }
  ];
});
