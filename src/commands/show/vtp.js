// src/commands/show/vtp.js — "show vtp status|password|counters". [P4-18]
CT.define('commands/show/vtp', ['model/vtp', 'model/vlan'], function (vtp, vlan) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var SWITCH = { deviceKinds: ['switch'] };
  var HELP = { show: 'Show running system information', vtp: 'VTP information', status: 'VTP domain status', password: 'VTP password', counters: 'VTP statistics' };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  // The IOS boot clock starts on 1 March 1993: "3-1-93 00:07:40".
  function stamp(ms) {
    var s = Math.floor(ms / 1000);
    var day = 1 + Math.floor(s / 86400);
    return '3-' + day + '-93 ' + pad2(Math.floor(s / 3600) % 24) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60);
  }
  function hex(b) { return '0x' + (b < 16 ? '0' : '') + b.toString(16).toUpperCase(); }

  function status(ctx) {
    var s = vtp.state(ctx.device);
    var d = vtp.digest(ctx.device).map(hex);
    var ip = vtp.updaterIp(ctx.device);
    var lines = [
      'VTP Version capable             : 1 to 2',
      'VTP version running             : ' + s.version,
      'VTP Domain Name                 : ' + (s.domain === null ? '' : s.domain),
      'VTP Pruning Mode                : ' + (s.pruning ? 'Enabled' : 'Disabled'),
      'VTP Traps Generation            : Disabled',
      'Device ID                       : ' + (ctx.profile.baseMac || '0000.0000.0000'),
      'Configuration last modified by ' + (s.updater || '0.0.0.0') + ' at ' + stamp(s.modifiedAt),
      ip === '0.0.0.0' ? 'Local updater ID is 0.0.0.0 (no valid interface found)' : 'Local updater ID is ' + ip + ' on interface Vl1 (lowest numbered VLAN interface found)',
      '',
      'Feature VLAN:',
      '--------------',
      'VTP Operating Mode                : ' + s.mode.charAt(0).toUpperCase() + s.mode.slice(1),
      'Maximum VLANs supported locally   : 255',
      'Number of existing VLANs          : ' + (vlan.ids(ctx.device).length + vlan.RESERVED.length),
      'Configuration Revision            : ' + s.revision,
      'MD5 digest                        : ' + d.slice(0, 8).join(' ') + ' ',
      '                                    ' + d.slice(8).join(' ') + ' '
    ];
    ctx.out.lines(lines);
  }

  function password(ctx) {
    var s = vtp.state(ctx.device);
    ctx.out.print(s.password === null ? 'The VTP password is not configured.' : 'VTP Password: ' + s.password);
  }

  function counters(ctx) {
    var s = vtp.state(ctx.device);
    var mine = s.mode === 'server' || s.mode === 'client';
    ctx.out.lines(['VTP statistics:', 'Summary advertisements received    : 0', 'Subset advertisements received     : 0', 'Request advertisements received    : 0',
      'Summary advertisements transmitted : ' + (mine ? 1 : 0), 'Subset advertisements transmitted  : 0', 'Request advertisements transmitted : 0',
      'Number of config revision errors   : 0', 'Number of config digest errors     : 0', 'Number of V1 summary errors        : 0']);
  }

  function spec(id, syntax, run) { return { id: id, modes: MODES, altScope: { vtp: SWITCH }, syntax: syntax, pipe: true, help: HELP, run: run }; }

  return [
    spec('show.vtp.status', 'show vtp status', status),
    spec('show.vtp.password', 'show vtp password', password),
    spec('show.vtp.counters', 'show vtp counters', counters)
  ];
});