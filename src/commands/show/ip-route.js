// src/commands/show/ip-route.js — "show ip route": the routing table, grouped by classful network as IOS does. [P4-01]
CT.define('commands/show/ip-route', ['util/ip'], function (ip) {
  'use strict';

  var CODES = [
    'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP',
    '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area',
    '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2',
    '       E1 - OSPF external type 1, E2 - OSPF external type 2',
    '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2',
    '       ia - IS-IS inter area, * - candidate default, U - per-user static route',
    '       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP',
    '       + - replicated route, % - next hop override',
    ''
  ];

  function classfulLength(network) {
    var first = parseInt(network.split('.')[0], 10);
    return first < 128 ? 8 : first < 192 ? 16 : 24;
  }

  function codeColumn(r) {
    var code = r.code === 'S' && r.mask === '0.0.0.0' ? 'S*' : r.code;
    if (r.code === 'O' && r.ext) code = r.mask === '0.0.0.0' ? 'O*' + r.ext : 'O ' + r.ext;
    else if (r.code === 'O' && r.ia) code = r.mask === '0.0.0.0' ? 'O*IA' : 'O IA';
    return (code + '        ').slice(0, 6);
  }

  function clock(ms) {
    var s = Math.floor(ms / 1000);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
  }

  function tail(r) {
    if (r.code === 'B') return ' [' + r.ad + '/' + r.metric + '] via ' + r.nextHop + ', ' + clock(r.age || 0);
    if (r.code === 'O' || r.code === 'D') return ' [' + r.ad + '/' + r.metric + '] via ' + r.nextHop + ', ' + clock(r.age || 0) + ', ' + r.iface;
    if (r.code !== 'S') return ' is directly connected, ' + r.iface;
    if (r.nextHop) return ' [' + r.ad + '/0] via ' + r.nextHop + (r.iface ? ', ' + r.iface : '');
    return ' is directly connected, ' + r.iface;
  }

  // One classful network: its header line when it is subnetted, then its routes.
  function group(major, classLen, routes) {
    var out = [];
    var lengths = {};
    var prefixes = {};
    routes.forEach(function (r) {
      lengths[ip.maskToPrefix(r.mask)] = true;
      prefixes[r.network + '/' + r.mask] = true;
    });
    var distinct = Object.keys(lengths);
    var count = Object.keys(prefixes).length;
    var subnetted = !(distinct.length === 1 && Number(distinct[0]) === classLen);
    var variably = distinct.length > 1;

    if (variably) out.push('      ' + major + '/' + classLen + ' is variably subnetted, ' + count + ' subnets, ' + distinct.length + ' masks');
    else if (subnetted) out.push('      ' + major + '/' + distinct[0] + ' is subnetted, ' + count + ' subnets');

    return out.concat(entries(routes, function (r) {
      var lead = subnetted ? codeColumn(r) + '   ' : codeColumn(r);
      return lead + (subnetted && !variably ? r.network : r.network + '/' + ip.maskToPrefix(r.mask));
    }));
  }

  // One line per route; further equal-cost paths to the same prefix line up under the first one's "[".
  function entries(routes, label) {
    var out = [];
    var previous = null;
    var column = 0;
    routes.forEach(function (r) {
      var key = r.network + '/' + r.mask;
      if (key === previous && (r.code === 'S' || r.code === 'O' || r.code === 'D' || r.code === 'B') && r.nextHop) {
        out.push(new Array(column + 1).join(' ') + tail(r).slice(1));
        return;
      }
      var head = label(r);
      previous = key;
      column = head.length + 1;
      out.push(head + tail(r));
    });
    return out;
  }

  function render(routes) {
    var def = routes.filter(function (r) { return r.mask === '0.0.0.0'; })[0];
    var gateway = !def ? 'Gateway of last resort is not set'
      : 'Gateway of last resort is ' + (def.nextHop || '0.0.0.0') + ' to network 0.0.0.0';
    var out = CODES.concat([gateway, '']);

    var majors = [];
    var byMajor = {};
    routes.forEach(function (r) {
      var classLen = classfulLength(r.network);
      // A route shorter than its classful length (a supernet, or the default) stands on its own.
      var alone = ip.maskToPrefix(r.mask) < classLen;
      var major = alone ? r.network + '/' + r.mask : ip.network(r.network, ip.prefixToMask(classLen));
      if (!byMajor[major]) { byMajor[major] = { classLen: classLen, alone: alone, routes: [] }; majors.push(major); }
      byMajor[major].routes.push(r);
    });

    majors.forEach(function (major) {
      var g = byMajor[major];
      if (g.alone) out = out.concat(entries(g.routes, function (r) { return codeColumn(r) + r.network + '/' + ip.maskToPrefix(r.mask); }));
      else out = out.concat(group(major, g.classLen, g.routes));
    });
    out.push('');
    return out;
  }

  return {
    id: 'show.ip.route',
    modes: ['user-exec', 'priv-exec'],
    altScope: { route: { deviceKinds: ['router'] } },
    syntax: 'show ip route [{connected|ospf|static|eigrp|bgp}:protocol]',
    pipe: true,
    help: { ip: 'IP information', route: 'IP routing table', connected: 'Connected', ospf: 'Open Shortest Path First (OSPF)', static: 'Static routes', eigrp: 'Enhanced Interior Gateway Routing Protocol (EIGRP)', bgp: 'Border Gateway Protocol (BGP)' },
    run: function (ctx) {
      var all = ctx.lab.routeTable();
      var wanted = { connected: ['C', 'L'], ospf: ['O'], static: ['S'], eigrp: ['D'], bgp: ['B'] }[ctx.args.protocol];
      var shown = wanted ? all.filter(function (r) { return wanted.indexOf(r.code) !== -1; }) : all;
      var lines = render(shown);
      if (wanted) {
        var def = all.filter(function (r) { return r.mask === '0.0.0.0'; })[0];
        lines[CODES.length] = !def ? 'Gateway of last resort is not set' : 'Gateway of last resort is ' + (def.nextHop || '0.0.0.0') + ' to network 0.0.0.0';
      }
      ctx.out.lines(lines);
    }
  };
});
