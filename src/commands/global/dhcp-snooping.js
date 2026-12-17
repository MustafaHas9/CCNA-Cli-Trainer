// src/commands/global/dhcp-snooping.js — "ip dhcp snooping [vlan <list>]", "ip dhcp snooping information option": the switch-side DHCP defences. [P4-13]
CT.define('commands/global/dhcp-snooping', ['model/vlan'], function (vlan) {
  'use strict';

  var BOTH = { deviceKinds: ['router', 'switch'] };
  var SWITCH = { deviceKinds: ['switch'] };
  // `ip` and `dhcp` are shared with the router's DHCP server commands, so only the snooping keywords are switch-only.
  var ALT = { ip: BOTH, dhcp: BOTH };
  var HELP = {
    ip: 'Global IP configuration subcommands', dhcp: 'Configure DHCP server and relay parameters', snooping: 'DHCP Snooping', vlan: 'DHCP Snooping vlan',
    '<word:vlans>': 'vlan range, example: 1,3-5,7,9-11', information: 'DHCP Snooping information', option: 'DHCP Snooping information option'
  };

  function lines(tree) {
    var s = tree.snooping;
    if (!s) return [];
    var out = [];
    if (s.vlans.length) out.push('ip dhcp snooping vlan ' + vlan.formatList(s.vlans));
    if (!s.option82) out.push('no ip dhcp snooping information option');
    if (s.enabled) out.push('ip dhcp snooping');
    return out;
  }

  return [
    {
      id: 'global.ip.dhcp.snooping', modes: ['global-config'], scope: SWITCH, altScope: ALT, syntax: 'ip dhcp snooping', help: HELP, no: { syntax: 'ip dhcp snooping' },
      render: { section: 'snooping', order: 10, lines: lines },
      examples: ['ip dhcp snooping vlan 1,10-12', 'no ip dhcp snooping information option', 'ip dhcp snooping'], examplesOn: 'switch',
      run: function (ctx) { ctx.config.snooping.enabled = !ctx.negated; ctx.configChanged('config'); }
    },
    {
      id: 'global.ip.dhcp.snooping.vlan', modes: ['global-config'], scope: SWITCH, altScope: ALT, syntax: 'ip dhcp snooping vlan <word:vlans>', help: HELP, no: { syntax: 'ip dhcp snooping vlan <word:vlans>' },
      run: function (ctx) {
        var list = vlan.parseList(ctx.args.vlans);
        if (!list) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
        var cur = ctx.config.snooping.vlans;
        ctx.config.snooping.vlans = (ctx.negated ? cur.filter(function (v) { return list.indexOf(v) === -1; }) : cur.concat(list.filter(function (v) { return cur.indexOf(v) === -1; }))).sort(function (a, b) { return a - b; });
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.ip.dhcp.snooping.option', modes: ['global-config'], scope: SWITCH, altScope: ALT, syntax: 'ip dhcp snooping information option', help: HELP, no: { syntax: 'ip dhcp snooping information option' },
      run: function (ctx) { ctx.config.snooping.option82 = !ctx.negated; ctx.configChanged('config'); }
    }
  ];
});