// src/content/days/day11.js — Day 11 pack: static routing and default routes (JITL Day 11). [P4-03]
CT.define('content/days/day11', [], function () {
  'use strict';

  // SW1 192.168.1.2 — .1 R1 10.0.0.1 — 10.0.0.2 R2
  var R1 = ['hostname R1', 'interface g0/0', 'ip address 192.168.1.1 255.255.255.0', 'no shutdown',
    'interface g0/1', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown'];
  var R2 = ['hostname R2', 'interface g0/0', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown'];
  var SW1 = ['hostname SW1', 'interface vlan 1', 'ip address 192.168.1.2 255.255.255.0', 'no shutdown', 'exit',
    'ip default-gateway 192.168.1.1'];
  var RETURN_ROUTE = 'ip route 192.168.1.0 255.255.255.0 10.0.0.1';

  function lab(role, extra) {
    extra = extra || {};
    return {
      preset: 'r1-r2-sw1',
      devices: {
        R1: { config: R1.concat(extra.R1 || []) },
        R2: { config: R2.concat(extra.R2 || []) },
        SW1: { config: extra.SW1 || SW1 }
      },
      start: { device: role, mode: 'priv-exec' }
    };
  }

  function config(lines) { return ['configure terminal'].concat(lines, ['end']); }

  function lanRoute(extra) {
    var check = { rule: 'route.static', device: 'R2', network: '192.168.1.0', mask: '255.255.255.0' };
    Object.keys(extra || {}).forEach(function (k) { check[k] = extra[k]; });
    return check;
  }

  var REACHES_R2 = { rule: 'ping', from: 'SW1', to: '10.0.0.2', expect: 'success', label: 'SW1 can ping R2 (10.0.0.2)' };

  var CHALLENGES = [
    {
      id: 'd11-cfg-next-hop', version: 1, type: 'config', day: 11, title: 'Teach R2 the way back', difficulty: 2,
      tags: ['static-route', 'ping'], blueprint: ['v1.1:3.3'],
      lab: lab('R2'),
      task: 'SW1 cannot ping R2 at 10.0.0.2 because R2 has no route to 192.168.1.0/24. Add a static route on R2 that points to R1 by next-hop address.',
      hints: ['A ping needs a route in both directions.', '"ip route <network> <mask> <next-hop>" in global configuration mode.'],
      checks: [lanRoute({ nextHop: '10.0.0.1' }), REACHES_R2],
      solution: { R2: config([RETURN_ROUTE]) },
      explanation: 'R1 is directly connected to both networks, but R2 only knows 10.0.0.0/30. Without a route to 192.168.1.0/24 it cannot send the reply.'
    },
    {
      id: 'd11-cfg-exit-interface', version: 1, type: 'config', day: 11, title: 'Route out of an interface', difficulty: 2,
      tags: ['static-route', 'exit-interface'], blueprint: ['v1.1:3.3'],
      lab: lab('R2'),
      task: 'Give R2 a static route to 192.168.1.0/24 that names its exit interface instead of a next-hop address.',
      hints: ['R2 reaches R1 through G0/0.'],
      checks: [lanRoute({ interface: 'g0/0' }), REACHES_R2],
      solution: { R2: config(['ip route 192.168.1.0 255.255.255.0 g0/0']) },
      explanation: 'With only an exit interface, R2 ARPs for each destination and R1 answers on its behalf (proxy ARP). "show ip route" lists the route as directly connected.'
    },
    {
      id: 'd11-cfg-default-route', version: 1, type: 'config', day: 11, title: 'A route for everything else', difficulty: 2,
      tags: ['default-route', 'static-route'], blueprint: ['v1.1:3.3'],
      lab: lab('R2'),
      task: 'R2 has only one way out. Configure a default route on R2 through R1.',
      hints: ['The default route matches every destination: network 0.0.0.0, mask 0.0.0.0.'],
      checks: [
        { rule: 'route.static', device: 'R2', network: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.0.0.1' },
        REACHES_R2
      ],
      solution: { R2: config(['ip route 0.0.0.0 0.0.0.0 10.0.0.1']) },
      explanation: 'A /0 route matches anything with no longer match. It appears as S* and sets the gateway of last resort.'
    },
    {
      id: 'd11-cfg-floating', version: 1, type: 'config', day: 11, title: 'Add a floating static route', difficulty: 3,
      tags: ['floating-static', 'administrative-distance'], blueprint: ['v1.1:3.3'],
      lab: lab('R2', { R2: [RETURN_ROUTE] }),
      task: 'R2 already routes to 192.168.1.0/24 via 10.0.0.1. Add a default route via 10.0.0.1 with an administrative distance of 200 as a backup.',
      hints: ['The distance is the last value on the "ip route" line.'],
      checks: [
        { rule: 'route.static', device: 'R2', network: '0.0.0.0', mask: '0.0.0.0', nextHop: '10.0.0.1', distance: 200 },
        lanRoute({ distance: 1 })
      ],
      solution: { R2: config(['ip route 0.0.0.0 0.0.0.0 10.0.0.1 200']) },
      explanation: 'A static route has distance 1 by default. A higher distance makes a route a backup for another route to the same prefix.'
    },
    {
      id: 'd11-trb-wrong-next-hop', version: 1, type: 'troubleshoot', day: 11, title: 'The route is there, the ping is not', difficulty: 3,
      tags: ['static-route', 'troubleshooting'], blueprint: ['v1.1:3.3'],
      lab: lab('R2', { R2: ['ip route 192.168.1.0 255.255.255.0 10.0.0.3'] }),
      task: 'R2 has a static route to 192.168.1.0/24, but SW1 still cannot ping 10.0.0.2. Fix R2.',
      hints: ['Check the next hop in "show running-config".', 'Remove the bad route before adding the right one.'],
      checks: [
        lanRoute({ nextHop: '10.0.0.1' }),
        { rule: 'not', check: lanRoute({ nextHop: '10.0.0.3' }), label: 'The wrong route is gone' },
        REACHES_R2
      ],
      solution: { R2: config(['no ip route 192.168.1.0 255.255.255.0 10.0.0.3', RETURN_ROUTE]) },
      explanation: '10.0.0.3 is the broadcast address of 10.0.0.0/30, not R1. A route to a next hop that never answers ARP drops everything sent along it.'
    },
    {
      id: 'd11-trb-missing-gateway', version: 1, type: 'troubleshoot', day: 11, title: 'The switch stays local', difficulty: 2,
      tags: ['default-gateway', 'troubleshooting'], blueprint: ['v1.1:1.6'],
      lab: lab('SW1', { R2: [RETURN_ROUTE], SW1: SW1.slice(0, 4) }),
      task: 'Routing on R1 and R2 is correct, but SW1 cannot ping 10.0.0.2. Fix SW1.',
      hints: ['A Layer 2 switch has no routing table. What does it use instead?'],
      checks: [REACHES_R2],
      solution: { SW1: config(['ip default-gateway 192.168.1.1']) },
      explanation: 'A switch sends traffic for other subnets to its default gateway, set with "ip default-gateway".'
    },
    {
      id: 'd11-rec-show-ip-route', version: 1, type: 'recall', day: 11, title: 'Read the routing table', difficulty: 1,
      tags: ['show-commands', 'recall'], blueprint: ['v1.1:3.1'],
      lab: lab('R1'),
      task: 'Display the routing table of R1.',
      hints: ['It is a "show ip ..." command.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show ip route', label: 'R1 ran "show ip route"' }],
      solution: { R1: ['show ip route'] },
      explanation: '"show ip route" lists connected (C), local (L) and static (S) routes; S* marks a default route.'
    },
    {
      id: 'd11-rec-traceroute', version: 1, type: 'recall', day: 11, title: 'Follow the path', difficulty: 1,
      tags: ['traceroute', 'recall'], blueprint: ['v1.1:3.1'],
      lab: lab('SW1', { R2: [RETURN_ROUTE] }),
      task: 'From SW1, list the routers a packet crosses on its way to 10.0.0.2.',
      hints: ['The command traces the route.'],
      checks: [{ rule: 'command.executed', device: 'SW1', command: 'traceroute 10.0.0.2', label: 'SW1 ran a traceroute' }],
      solution: { SW1: ['traceroute 10.0.0.2'] },
      explanation: 'Traceroute sends probes with a growing TTL, so each router on the path identifies itself in turn.'
    }
  ];

  return { day: 11, title: 'Static routing', challenges: CHALLENGES };
});
