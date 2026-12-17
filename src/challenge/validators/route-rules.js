// src/challenge/validators/route-rules.js — static route rules. [P4-03]
CT.define('challenge/validators/route-rules', [], function () {
  'use strict';
  return [
    {
      // A configured "ip route" line. Next hop, exit interface and distance are checked only when named.
      rule: 'route.static',
      params: { device: 'role', network: 'ip', mask: 'ip', 'nextHop?': 'ip', 'interface?': 'string', 'distance?': 'int' },
      describe: function (p) { return p.device + ' has a static route to ' + p.network + ' ' + p.mask; },
      check: function (view, p) {
        var routes = view.config(p.device).ip.routes || [];
        var port = p.interface ? view.iface(p.device, p.interface) : null;
        var found = routes.some(function (r) {
          return r.network === p.network && r.mask === p.mask &&
            (p.nextHop === undefined || r.nextHop === p.nextHop) &&
            (p.interface === undefined || r.iface === port) &&
            (p.distance === undefined || r.ad === p.distance);
        });
        return { pass: found, detail: found ? 'route configured' : 'no matching "ip route"' };
      }
    },
    {
      // "ip routing" on a multilayer switch (routers always route; only a switch has the flag).
      rule: 'ip.routing',
      params: { device: 'role' },
      describe: function (p) { return p.device + ' has IP routing enabled'; },
      check: function (view, p) {
        var on = !!view.config(p.device).ipRouting;
        return { pass: on, detail: on ? 'ip routing is on' : '"ip routing" is not configured' };
      }
    }
  ];
});
