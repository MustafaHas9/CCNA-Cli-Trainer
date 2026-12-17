// src/commands/show/port-security.js — show port-security [interface IF | address], show errdisable recovery. [P4-13]
CT.define('commands/show/port-security', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var SWITCH_SEC = { 'port-security': { deviceKinds: ['switch'] } };
  var SWITCH_ERR = { errdisable: { deviceKinds: ['switch'] } };
  var HELP = {
    show: 'Show running system information', 'port-security': 'Show secure port information', interface: 'Show secure port information on an interface',
    address: 'Show secure address information', '<interface:if>': 'Interface name', errdisable: 'Show errdisable information', recovery: 'Show errdisable recovery timer information'
  };
  var CAUSES = ['arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'dtp-flap', 'gbic-invalid', 'inline-power', 'l2ptguard', 'link-flap', 'mac-limit', 'loopback',
    'pagp-flap', 'pppoe-ia-rate-limit', 'psecure-violation', 'security-violation', 'sfp-config-mismatch', 'storm-control', 'udld', 'unicast-flood', 'vmps'];
  var FOOT = ['Total Addresses in System (excluding one mac per port)     : ', 'Max Addresses limit in System (excluding one mac per port) : 1024'];

  function securePorts(ctx) {
    return modelConfig.listInterfaceNames(ctx.profile).filter(function (n) {
      var ifc = ctx.config.interfaces[n];
      return ifc.portSec && ifc.portSec.enabled;
    });
  }

  function summary(ctx) {
    var ports = securePorts(ctx);
    if (!ports.length) { ctx.out.print('Total Addresses in System (excluding one mac per port)     : 0'); ctx.out.print(FOOT[1]); return; }
    var extra = 0;
    var lines = ['Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)',
      '--------------------------------------------------------------------'];
    ports.forEach(function (n) {
      var ps = ctx.config.interfaces[n].portSec;
      var state = ctx.lab.portSecState(n);
      var cur = ctx.lab.secureAddresses(n).length;
      extra += Math.max(0, cur - 1);
      lines.push(text.padLeft(ifname.short(n, ctx.profile), 12) + text.padLeft(ps.max, 15) + text.padLeft(cur, 13) + text.padLeft(state ? state.violations : 0, 19) +
        text.padLeft(ps.violation.charAt(0).toUpperCase() + ps.violation.slice(1), 16));
    });
    lines.push('----------------------------------------------------------------------', FOOT[0] + extra, FOOT[1]);
    ctx.out.lines(lines);
  }

  function detail(ctx) {
    var n = ctx.args.if;
    var ifc = ctx.config.interfaces[n];
    if (!ifc || !ifc.portSec || !ifc.portSec.enabled) {
      if (ifc && ifc.portSec) { ctx.out.lines(['Port Security              : Disabled', 'Port Status                : Secure-down', 'Violation Mode             : Shutdown', 'Aging Time                 : 0 mins',
        'Aging Type                 : Absolute', 'SecureStatic Address Aging : Disabled', 'Maximum MAC Addresses      : 1', 'Total MAC Addresses        : 0', 'Configured MAC Addresses   : 0',
        'Sticky MAC Addresses       : 0', 'Last Source Address:Vlan   : 0000.0000.0000:0', 'Security Violation Count   : 0']); }
      return;
    }
    var ps = ifc.portSec;
    var state = ctx.lab.portSecState(n) || { violations: 0, lastMac: null, lastVlan: 0 };
    var d = ctx.lab.iface(n);
    var status = d.errdisabled ? 'Secure-shutdown' : (d.protocol === 'up' ? 'Secure-up' : 'Secure-down');
    var all = ctx.lab.secureAddresses(n);
    ctx.out.lines(['Port Security              : Enabled', 'Port Status                : ' + status, 'Violation Mode             : ' + ps.violation.charAt(0).toUpperCase() + ps.violation.slice(1),
      'Aging Time                 : ' + ps.aging.time + ' mins', 'Aging Type                 : ' + ps.aging.type.charAt(0).toUpperCase() + ps.aging.type.slice(1),
      'SecureStatic Address Aging : Disabled', 'Maximum MAC Addresses      : ' + ps.max, 'Total MAC Addresses        : ' + all.length,
      'Configured MAC Addresses   : ' + ps.macs.filter(function (m) { return !m.sticky; }).length, 'Sticky MAC Addresses       : ' + ps.macs.filter(function (m) { return m.sticky; }).length,
      'Last Source Address:Vlan   : ' + (state.lastMac || '0000.0000.0000') + ':' + state.lastVlan, 'Security Violation Count   : ' + state.violations]);
  }

  function addresses(ctx) {
    var lines = ['               Secure Mac Address Table', '-------------------------------------------------------------------',
      'Vlan    Mac Address       Type                          Ports   Remaining Age', '                                                                   (mins)',
      '----    -----------       ----                          -----   -------------'];
    var extra = 0;
    securePorts(ctx).forEach(function (n) {
      var list = ctx.lab.secureAddresses(n);
      extra += Math.max(0, list.length - 1);
      list.forEach(function (a) {
        lines.push(text.padLeft(a.vlan, 4) + '    ' + text.padRight(a.mac, 18) + text.padRight(a.type, 30) + text.padRight(ifname.short(n, ctx.profile), 8) + '   ' + (a.remaining === null ? '-' : a.remaining));
      });
    });
    lines.push('-------------------------------------------------------------------', FOOT[0] + extra, FOOT[1]);
    ctx.out.lines(lines);
  }

  function recovery(ctx) {
    var e = ctx.config.errdisable;
    var on = function (c) { return e.recovery.indexOf(c) !== -1 || e.recovery.indexOf('all') !== -1; };
    var lines = ['ErrDisable Reason            Timer Status', '-----------------            --------------'];
    CAUSES.forEach(function (c) { lines.push(text.padRight(c, 29) + (on(c) ? 'Enabled' : 'Disabled')); });
    lines.push('', 'Timer interval: ' + e.interval + ' seconds', '');
    var pending = [];
    var now = ctx.clock.now();
    var downed = ctx.lab.errdisabled();
    Object.keys(downed).forEach(function (port) {
      if (!on(downed[port].cause)) return;
      pending.push('  ' + text.padRight(ifname.short(port, ctx.profile), 16) + text.padRight(downed[port].cause, 24) + Math.max(0, Math.ceil((downed[port].at + e.interval * 1000 - now) / 1000)));
    });
    if (pending.length) lines.push('Interfaces that will be enabled at the next timeout:', '', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------', pending.join('\n'));
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.port-security', modes: MODES, altScope: SWITCH_SEC, syntax: 'show port-security', pipe: true, help: HELP, run: summary },
    { id: 'show.port-security.interface', modes: MODES, altScope: SWITCH_SEC, syntax: 'show port-security interface <interface:if>', pipe: true, help: HELP, run: detail },
    { id: 'show.port-security.address', modes: MODES, altScope: SWITCH_SEC, syntax: 'show port-security address', pipe: true, help: HELP, run: addresses },
    { id: 'show.errdisable.recovery', modes: MODES, altScope: SWITCH_ERR, syntax: 'show errdisable recovery', pipe: true, help: HELP, run: recovery }
  ];
});