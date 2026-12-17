// src/commands/interface/ospfv3.js — "ipv6 ospf ..." interface commands: area, cost, priority, timers, network type. [P4-16]
CT.define('commands/interface/ospfv3', [], function () {
  'use strict';

  var SCOPE = { ifKinds: ['routed', 'subif', 'loopback', 'svi'], needL3For: ['svi'] };
  var IP = { ipv6: 'IPv6 interface subcommands', ospf: 'OSPF interface commands' };

  function spec(id, syntax, help, noSyntax, order, line, example, run) {
    return {
      id: id, modes: ['config-if', 'config-if-range'], scope: SCOPE, syntax: syntax, help: Object.assign({}, IP, help),
      no: { syntax: noSyntax },
      render: { section: 'interface', order: order, lines: function (ifc) { return ifc.ospf3 ? line(ifc.ospf3) : []; } },
      examples: [example], run: run
    };
  }

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { fn(ctx.config.interfaces[name].ospf3); });
    ctx.configChanged('config');
  }

  // IOS picks a router ID from an IPv4 address; without one the process cannot start until "router-id" is set.
  function noRouterId(config) {
    if (config.ospfv3.routerId) return false;
    return !Object.keys(config.interfaces).some(function (n) { return config.interfaces[n].ip; });
  }

  return [
    spec('if.ospfv3.area', 'ipv6 ospf <number(1-65535):pid> area <number(0-4294967295):area>',
      { '<number(1-65535):pid>': 'Process ID', area: 'Set the OSPF area ID', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value' },
      'ipv6 ospf <number(1-65535):pid> area', 55, function (o) { return o.area === null ? [] : [' ipv6 ospf ' + o.pid + ' area ' + o.area]; },
      'interface GigabitEthernet0/0\n ipv6 ospf 1 area 0',
      function (ctx) {
        if (!ctx.negated) {
          var p = ctx.config.ospfv3;
          if (p && p.pid !== ctx.args.pid) { ctx.out.print('% Only one OSPFv3 process (' + p.pid + ') is supported by this trainer'); return; }
          if (!p) ctx.config.ospfv3 = { pid: ctx.args.pid, routerId: null, passive: [], passiveDefault: false, nonPassive: [], defaultOriginate: null, refBw: 100 };
          if (noRouterId(ctx.config)) ctx.out.print('%OSPFv3-4-NORTRID: Process ' + ctx.args.pid + ' could not pick a router-id, please configure manually');
        }
        each(ctx, function (o) { o.area = ctx.negated ? null : ctx.args.area; o.pid = ctx.negated ? null : ctx.args.pid; });
      }),

    spec('if.ospfv3.cost', 'ipv6 ospf cost <number(1-65535):cost>', { cost: 'Interface cost', '<number(1-65535):cost>': 'Cost' },
      'ipv6 ospf cost', 56, function (o) { return o.cost === null ? [] : [' ipv6 ospf cost ' + o.cost]; },
      'interface GigabitEthernet0/0\n ipv6 ospf cost 10',
      function (ctx) { each(ctx, function (o) { o.cost = ctx.negated ? null : ctx.args.cost; }); }),

    spec('if.ospfv3.priority', 'ipv6 ospf priority <number(0-255):priority>', { priority: 'Router priority', '<number(0-255):priority>': 'Priority' },
      'ipv6 ospf priority', 57, function (o) { return o.priority === 1 ? [] : [' ipv6 ospf priority ' + o.priority]; },
      'interface GigabitEthernet0/0\n ipv6 ospf priority 200',
      function (ctx) { each(ctx, function (o) { o.priority = ctx.negated ? 1 : ctx.args.priority; }); }),

    spec('if.ospfv3.hello', 'ipv6 ospf hello-interval <number(1-65535):seconds>', { 'hello-interval': 'Time between HELLO packets', '<number(1-65535):seconds>': 'Seconds' },
      'ipv6 ospf hello-interval', 58, function (o) { return o.hello === null ? [] : [' ipv6 ospf hello-interval ' + o.hello]; },
      'interface GigabitEthernet0/0\n ipv6 ospf hello-interval 5',
      function (ctx) { each(ctx, function (o) { o.hello = ctx.negated ? null : ctx.args.seconds; }); }),

    spec('if.ospfv3.dead', 'ipv6 ospf dead-interval <number(1-65535):seconds>', { 'dead-interval': 'Interval after which a neighbor is declared dead', '<number(1-65535):seconds>': 'Seconds' },
      'ipv6 ospf dead-interval', 59, function (o) { return o.dead === null ? [] : [' ipv6 ospf dead-interval ' + o.dead]; },
      'interface GigabitEthernet0/0\n ipv6 ospf dead-interval 20',
      function (ctx) { each(ctx, function (o) { o.dead = ctx.negated ? null : ctx.args.seconds; }); }),

    spec('if.ospfv3.network', 'ipv6 ospf network {broadcast|point-to-point}:type',
      { network: 'Network type', broadcast: 'Specify OSPF broadcast multi-access network', 'point-to-point': 'Specify OSPF point-to-point network' },
      'ipv6 ospf network', 60, function (o) { return o.network === null ? [] : [' ipv6 ospf network ' + o.network]; },
      'interface GigabitEthernet0/0\n ipv6 ospf network point-to-point',
      function (ctx) { each(ctx, function (o) { o.network = ctx.negated ? null : ctx.args.type; }); })
  ];
});