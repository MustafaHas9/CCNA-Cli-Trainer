// src/commands/exec/clear-mac.js — "clear mac address-table dynamic [address H.H.H | interface IF]". [P2-09]
CT.define('commands/exec/clear-mac', [], function () {
  'use strict';

  var HELP = {
    clear: 'Reset functions', mac: 'MAC forwarding table', 'address-table': 'MAC forwarding table', dynamic: 'dynamic entries only',
    address: 'address keyword', interface: 'interface keyword', '<mac:mac>': '48 bit mac address', '<interface:if>': 'Interface name'
  };
  // Only "mac" is switch-only: "clear" is shared with the other clear commands.
  var ALT_SCOPE = { mac: { deviceKinds: ['switch'] } };

  function spec(id, syntax, filterFor) {
    return {
      id: id, modes: ['priv-exec'], altScope: ALT_SCOPE, syntax: syntax, help: HELP,
      run: function (ctx) { ctx.lab.clearMac(filterFor(ctx.args)); }
    };
  }

  return [
    spec('clear.mac.address-table.dynamic', 'clear mac address-table dynamic', function () { return null; }),
    spec('clear.mac.address-table.dynamic.address', 'clear mac address-table dynamic address <mac:mac>', function (a) { return { address: a.mac }; }),
    spec('clear.mac.address-table.dynamic.interface', 'clear mac address-table dynamic interface <interface:if>', function (a) { return { interface: a.if }; })
  ];
});
