// src/commands/interface/lldp.js — "lldp transmit" and "lldp receive": LLDP frames sent or accepted on one interface.
CT.define('commands/interface/lldp', [], function () {
  'use strict';

  var BASE = { lldp: 'LLDP interface subcommands' };

  function spec(direction, text) {
    var field = direction;
    var helpText = {}; helpText[direction] = text;
    return {
      id: 'if.lldp.' + direction,
      modes: ['config-if', 'config-if-range'],
      syntax: 'lldp ' + direction,
      help: Object.assign({}, BASE, helpText),
      no: { syntax: 'lldp ' + direction },
      // Both directions are on by default, so only the disabled ones are written out.
      render: { section: 'interface', order: direction === 'transmit' ? 82 : 83, lines: function (ifc) { return ifc.lldp && ifc.lldp[field] === false ? [' no lldp ' + direction] : []; } },
      examples: ['interface GigabitEthernet0/0\n no lldp ' + direction],
      run: function (ctx) {
        ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].lldp[field] = !ctx.negated; });
        ctx.configChanged('config');
      }
    };
  }

  return [
    spec('transmit', 'Enable LLDP transmit on interface'),
    spec('receive', 'Enable LLDP reception on interface')
  ];
});
