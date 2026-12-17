// src/commands/global/arp-inspection.js — "ip arp inspection vlan <list>": Dynamic ARP Inspection on selected VLANs. [P4-13]
CT.define('commands/global/arp-inspection', ['model/vlan'], function (vlan) {
  'use strict';

  var BOTH = { deviceKinds: ['router', 'switch'] };
  var SWITCH = { deviceKinds: ['switch'] };
  var HELP = {
    ip: 'Global IP configuration subcommands', arp: 'Configure ARP features', inspection: 'Configure ARP inspection', vlan: 'Enable/Disable ARP Inspection on vlans',
    '<word:vlans>': 'vlan range, example: 1,3-5,7,9-11'
  };

  return [{
    id: 'global.ip.arp.inspection.vlan', modes: ['global-config'], scope: SWITCH, altScope: { ip: BOTH }, syntax: 'ip arp inspection vlan <word:vlans>', help: HELP, no: { syntax: 'ip arp inspection vlan <word:vlans>' },
    render: { section: 'snooping', order: 20, lines: function (tree) { return tree.arpInspect && tree.arpInspect.vlans.length ? ['ip arp inspection vlan ' + vlan.formatList(tree.arpInspect.vlans)] : []; } },
    examples: ['ip arp inspection vlan 1,10'], examplesOn: 'switch',
    run: function (ctx) {
      var list = vlan.parseList(ctx.args.vlans);
      if (!list) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
      var cur = ctx.config.arpInspect.vlans;
      ctx.config.arpInspect.vlans = (ctx.negated ? cur.filter(function (v) { return list.indexOf(v) === -1; }) : cur.concat(list.filter(function (v) { return cur.indexOf(v) === -1; }))).sort(function (a, b) { return a - b; });
      ctx.configChanged('config');
    }
  }];
});