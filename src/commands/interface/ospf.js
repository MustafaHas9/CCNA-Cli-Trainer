// src/commands/interface/ospf.js — "ip ospf ..." interface commands: cost, priority, timers, network type, area. [P4-08]
CT.define('commands/interface/ospf', [], function () {
  'use strict';

  var SCOPE = { ifKinds: ['routed', 'subif', 'loopback', 'svi'], needL3For: ['svi'] };
  var IP = { ip: 'Interface Internet Protocol config commands', ospf: 'OSPF interface commands' };

  function spec(id, syntax, help, noSyntax, order, line, example, run) {
    return {
      id: id, modes: ['config-if', 'config-if-range'], scope: SCOPE, syntax: syntax, help: Object.assign({}, IP, help),
      no: { syntax: noSyntax },
      render: { section: 'interface', order: order, lines: function (ifc, name) { return ifc.ospf ? line(ifc.ospf) : []; } },
      examples: [example], run: run
    };
  }

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) { fn(ctx.config.interfaces[name].ospf); });
    ctx.configChanged('config');
  }

  return [
    spec('if.ospf.cost', 'ip ospf cost <number(1-65535):cost>', { cost: 'Interface cost', '<number(1-65535):cost>': 'Cost' },
      'ip ospf cost', 45, function (o) { return o.cost === null ? [] : [' ip ospf cost ' + o.cost]; },
      'interface GigabitEthernet0/0\n ip ospf cost 10',
      function (ctx) { each(ctx, function (o) { o.cost = ctx.negated ? null : ctx.args.cost; }); }),

    spec('if.ospf.priority', 'ip ospf priority <number(0-255):priority>', { priority: 'Router priority', '<number(0-255):priority>': 'Priority' },
      'ip ospf priority', 46, function (o) { return o.priority === 1 ? [] : [' ip ospf priority ' + o.priority]; },
      'interface GigabitEthernet0/0\n ip ospf priority 200',
      function (ctx) { each(ctx, function (o) { o.priority = ctx.negated ? 1 : ctx.args.priority; }); }),

    spec('if.ospf.hello', 'ip ospf hello-interval <number(1-65535):seconds>', { 'hello-interval': 'Time between HELLO packets', '<number(1-65535):seconds>': 'Seconds' },
      'ip ospf hello-interval', 47, function (o) { return o.hello === null ? [] : [' ip ospf hello-interval ' + o.hello]; },
      'interface GigabitEthernet0/0\n ip ospf hello-interval 5',
      function (ctx) { each(ctx, function (o) { o.hello = ctx.negated ? null : ctx.args.seconds; }); }),

    spec('if.ospf.dead', 'ip ospf dead-interval <number(1-65535):seconds>', { 'dead-interval': 'Interval after which a neighbor is declared dead', '<number(1-65535):seconds>': 'Seconds' },
      'ip ospf dead-interval', 48, function (o) { return o.dead === null ? [] : [' ip ospf dead-interval ' + o.dead]; },
      'interface GigabitEthernet0/0\n ip ospf dead-interval 20',
      function (ctx) { each(ctx, function (o) { o.dead = ctx.negated ? null : ctx.args.seconds; }); }),

    spec('if.ospf.network', 'ip ospf network {broadcast|point-to-point}:type',
      { network: 'Network type', broadcast: 'Specify OSPF broadcast multi-access network', 'point-to-point': 'Specify OSPF point-to-point network' },
      'ip ospf network', 49, function (o) { return o.network === null ? [] : [' ip ospf network ' + o.network]; },
      'interface GigabitEthernet0/0\n ip ospf network point-to-point',
      function (ctx) { each(ctx, function (o) { o.network = ctx.negated ? null : ctx.args.type; }); }),

    spec('if.ospf.area', 'ip ospf <number(1-65535):pid> area <number(0-4294967295):area>',
      { '<number(1-65535):pid>': 'Process ID', area: 'Set the OSPF area ID', '<number(0-4294967295):area>': 'OSPF area ID as a decimal value' },
      'ip ospf <number(1-65535):pid> area', 50, function (o) { return o.area === null ? [] : [' ip ospf ' + o.pid + ' area ' + o.area]; },
      'interface GigabitEthernet0/0\n ip ospf 1 area 0',
      function (ctx) { each(ctx, function (o) { o.area = ctx.negated ? null : ctx.args.area; o.pid = ctx.args.pid; }); })
  ];
});
