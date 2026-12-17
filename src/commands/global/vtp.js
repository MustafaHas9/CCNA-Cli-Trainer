// src/commands/global/vtp.js — "vtp mode|domain|password|version|pruning" (VTP lives in vlan.dat, so none of it is in running-config). [P4-18]
CT.define('commands/global/vtp', ['model/vtp'], function (vtp) {
  'use strict';

  var SWITCH = { deviceKinds: ['switch'] };
  var HELP = {
    vtp: 'Configure global VTP state', mode: 'Configure VTP device mode', client: 'Set the device to client mode.', server: 'Set the device to server mode.',
    transparent: 'Set the device to transparent mode.', off: 'Set the device to off mode.', domain: 'Set the name of the VTP administrative domain.',
    '<word:name>': 'The ascii name of the VTP administrative domain.', password: 'Set the password for the VTP administrative domain', '<word:password>': 'The ascii name of the VTP password',
    version: 'Set the administrative domain VTP version', '<number(1-2):version>': 'Set the administrative domain VTP version number', pruning: 'Set the adminstrative domain to VTP pruning enabled'
  };
  var NAMES = { server: 'SERVER', client: 'CLIENT', transparent: 'TRANSPARENT', off: 'OFF' };

  function spec(id, syntax, run, no) { return Object.assign({ id: id, modes: ['global-config'], scope: SWITCH, syntax: syntax, help: HELP, run: run }, no ? { no: { syntax: no } } : {}); }

  return [
    spec('global.vtp.mode', 'vtp mode {server|client|transparent|off}:mode', function (ctx) {
      var s = vtp.state(ctx.device);
      var mode = ctx.args.mode;
      if (s.mode === mode) { ctx.out.print('Device mode already VTP ' + NAMES[mode] + '.'); return; }
      s.mode = mode;
      if (mode === 'transparent') s.revision = 0;
      ctx.out.print('Setting device to VTP ' + NAMES[mode] + ' mode.');
      ctx.configChanged('config');
    }),
    spec('global.vtp.domain', 'vtp domain <word:name>', function (ctx) {
      var s = vtp.state(ctx.device);
      var name = ctx.args.name.slice(0, 32);
      if (s.domain === name) { ctx.out.print('Domain name already set to ' + name + '.'); return; }
      ctx.out.print('Changing VTP domain name from ' + (s.domain === null ? 'NULL' : s.domain) + ' to ' + name);
      s.domain = name;
      s.revision = 0;
      ctx.configChanged('config');
    }),
    spec('global.vtp.password', 'vtp password <word:password>', function (ctx) {
      var s = vtp.state(ctx.device);
      if (ctx.negated) { s.password = null; ctx.out.print('Clearing device VLAN database password.'); }
      else { s.password = ctx.args.password; ctx.out.print('Setting device VLAN database password to ' + ctx.args.password); }
      ctx.configChanged('config');
    }, 'vtp password [<word:password>]'),
    spec('global.vtp.version', 'vtp version <number(1-2):version>', function (ctx) {
      var s = vtp.state(ctx.device);
      if (s.mode === 'client') { ctx.out.print('Cannot modify version in VTP client mode'); return; }
      s.version = ctx.args.version;
      ctx.configChanged('config');
    }),
    spec('global.vtp.pruning', 'vtp pruning', function (ctx) {
      vtp.state(ctx.device).pruning = !ctx.negated;
      ctx.out.print(ctx.negated ? 'Pruning switched off' : 'Pruning switched on');
      ctx.configChanged('config');
    }, 'vtp pruning')
  ];
});