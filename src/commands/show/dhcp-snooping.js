// src/commands/show/dhcp-snooping.js — "show ip dhcp snooping" and "show ip dhcp snooping binding". [P4-13]
CT.define('commands/show/dhcp-snooping', ['util/text', 'model/config', 'model/ifname', 'model/vlan'], function (text, modelConfig, ifname, vlan) {
  'use strict';

  var BOTH = { deviceKinds: ['router', 'switch'] };
  var SWITCH = { deviceKinds: ['switch'] };
  var ALT = { dhcp: BOTH, snooping: SWITCH };
  var HELP = { show: 'Show running system information', ip: 'IP information', dhcp: 'Show items in the DHCP database', snooping: 'DHCP snooping', binding: 'DHCP snooping binding entries' };

  function colonMac(dotted) { return dotted.replace(/\./g, '').replace(/(..)(?=.)/g, '$1:').toUpperCase(); }

  function summary(ctx) {
    var s = ctx.config.snooping;
    var list = s.vlans.length ? vlan.formatList(s.vlans) : '';
    var out = ['Switch DHCP snooping is ' + (s.enabled ? 'enabled' : 'disabled'), 'DHCP snooping is configured on following VLANs:', list,
      'DHCP snooping is operational on following VLANs:', s.enabled ? list : '', 'DHCP snooping is configured on the following L3 Interfaces:', '',
      'Insertion of option 82 is ' + (s.option82 ? 'enabled' : 'disabled')];
    if (s.option82) out.push('   circuit-id default format: vlan-mod-port', '   remote-id: ' + (ctx.profile.baseMac || '0000.0000.0000').toUpperCase() + ' (MAC)');
    out.push('Option 82 on untrusted port is not allowed', 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled',
      'DHCP snooping trust/rate is configured on the following Interfaces:', '',
      'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------');
    modelConfig.listInterfaceNames(ctx.profile).forEach(function (n) {
      var snoop = ctx.config.interfaces[n].snoop;
      if (!snoop || (!snoop.trust && !snoop.rate)) return;
      out.push(text.padRight(n, 27) + text.padRight(snoop.trust ? 'yes' : 'no', 11) + text.padRight(snoop.trust ? 'yes' : 'no', 16) + (snoop.rate || 'unlimited'), '   Custom circuit-ids:');
    });
    ctx.out.lines(out);
  }

  function binding(ctx) {
    var rows = ctx.lab.snoopBindings();
    var out = ['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------'];
    rows.forEach(function (b) {
      out.push(text.padRight(colonMac(b.mac), 20) + text.padRight(b.ip, 17) + text.padRight(b.leaseLeft, 12) + text.padRight('dhcp-snooping', 15) + text.padRight(b.vlan, 6) + b.port);
    });
    out.push('Total number of bindings: ' + rows.length);
    ctx.out.lines(out);
  }

  return [
    { id: 'show.ip.dhcp.snooping', modes: ['user-exec', 'priv-exec'], altScope: ALT, syntax: 'show ip dhcp snooping', pipe: true, help: HELP, run: summary },
    { id: 'show.ip.dhcp.snooping.binding', modes: ['user-exec', 'priv-exec'], altScope: ALT, syntax: 'show ip dhcp snooping binding', pipe: true, help: HELP, run: binding }
  ];
});