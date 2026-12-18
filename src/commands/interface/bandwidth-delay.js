// src/commands/interface/bandwidth-delay.js - "bandwidth <kbps>" and "delay <tens of microseconds>": the values EIGRP uses for its metric. [P4-33]
CT.define('commands/interface/bandwidth-delay', [], function () {
  'use strict';

  var SCOPE = { ifKinds: ['routed', 'subif'] };

  function setter(field) {
    return function (ctx) {
      ctx.modeContext.interfaces.forEach(function (name) {
        var ifc = ctx.config.interfaces[name];
        if (ifc && ifc[field] !== undefined) ifc[field] = ctx.negated ? null : ctx.args.value;
      });
      ctx.configChanged('config');
    };
  }

  return [
    {
      id: 'if.bandwidth', modes: ['config-if'], scope: SCOPE,
      syntax: 'bandwidth <number(1-10000000):value>',
      help: { bandwidth: 'Set bandwidth informational parameter', '<number(1-10000000):value>': 'Bandwidth in kilobits' },
      no: { syntax: 'bandwidth [<number(1-10000000):value>]' },
      render: { section: 'interface', order: 12, lines: function (ifc) { return ifc.bandwidth ? [' bandwidth ' + ifc.bandwidth] : []; } },
      examples: ['interface GigabitEthernet0/0\n bandwidth 512'],
      run: setter('bandwidth')
    },
    {
      id: 'if.delay', modes: ['config-if'], scope: SCOPE,
      syntax: 'delay <number(1-16777215):value>',
      help: { delay: 'Specify interface throughput delay', '<number(1-16777215):value>': 'Throughput delay (tens of microseconds)' },
      no: { syntax: 'delay [<number(1-16777215):value>]' },
      render: { section: 'interface', order: 13, lines: function (ifc) { return ifc.delay ? [' delay ' + ifc.delay] : []; } },
      examples: ['interface GigabitEthernet0/0\n delay 500'],
      run: setter('delay')
    }
  ];
});