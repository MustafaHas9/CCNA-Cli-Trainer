// src/commands/show/arp-inspection.js — "show ip arp inspection [interfaces]": Dynamic ARP Inspection status and counters. [P4-13]
CT.define('commands/show/arp-inspection', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var HELP = { show: 'Show running system information', ip: 'IP information', arp: 'IP ARP table', inspection: 'Show Dynamic ARP Inspection', interfaces: 'Show Dynamic ARP Inspection interface trust state' };

  function summary(ctx) {
    var vlans = ctx.config.arpInspect.vlans;
    var stats = ctx.lab.daiStats();
    var out = ['Source Mac Validation      : Disabled', 'Destination Mac Validation : Disabled', 'IP Address Validation      : Disabled', ''];
    if (!vlans.length) { ctx.out.lines(out.slice(0, 4)); return; }
    out.push(' Vlan     Configuration    Operation   ACL Match          Static ACL', ' ----     -------------    ---------   ---------          ----------');
    vlans.forEach(function (v) { out.push(text.padLeft(v, 5) + '     Enabled          Active'); });
    out.push('', ' Vlan     ACL Logging      DHCP Logging      Probe Logging', ' ----     -----------      ------------      -------------');
    vlans.forEach(function (v) { out.push(text.padLeft(v, 5) + '     Deny             Deny              Off'); });
    out.push('', ' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops', ' ----      ---------        -------     ----------      ---------');
    vlans.forEach(function (v) { var d = stats[v] || 0; out.push(text.padLeft(v, 5) + text.padLeft(0, 15) + text.padLeft(d, 15) + text.padLeft(d, 15) + text.padLeft(0, 15)); });
    ctx.out.lines(out);
  }

  function interfaces(ctx) {
    var out = [' Interface        Trust State     Rate (pps)    Burst Interval', ' ---------------  -----------     ----------    --------------'];
    modelConfig.listInterfaceNames(ctx.profile).forEach(function (n) {
      var s = ctx.config.interfaces[n].snoop;
      if (!s) return;
      out.push(' ' + text.padRight(ifname.short(n, ctx.profile), 17) + text.padRight(s.arpTrust ? 'Trusted' : 'Untrusted', 16) + text.padRight(s.arpTrust ? 'None' : 15, 14) + (s.arpTrust ? 'N/A' : 1));
    });
    ctx.out.lines(out);
  }

  var SWITCH = { deviceKinds: ['switch'] };
  return [
    { id: 'show.ip.arp.inspection', modes: ['user-exec', 'priv-exec'], altScope: { inspection: SWITCH }, syntax: 'show ip arp inspection', pipe: true, help: HELP, run: summary },
    { id: 'show.ip.arp.inspection.interfaces', modes: ['user-exec', 'priv-exec'], altScope: { inspection: SWITCH }, syntax: 'show ip arp inspection interfaces', pipe: true, help: HELP, run: interfaces }
  ];
});