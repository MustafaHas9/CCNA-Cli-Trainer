// src/commands/interface/switchport.js — access and trunk settings of a switch port. [P4-04]
CT.define('commands/interface/switchport', ['model/vlan', 'model/config'], function (vlan, modelConfig) {
  'use strict';

  var MODES = ['config-if', 'config-if-range'];
  var L2 = { ifKinds: ['l2', 'pchan'] };
  // The keyword itself stays visible on a routed port of a multilayer switch, so that plain "switchport" can undo "no switchport".
  var ROOT = { ifKinds: ['l2', 'pchan', 'routed'], needL3For: ['routed'] };

  function each(ctx, fn) {
    ctx.modeContext.interfaces.forEach(function (name) {
      fn(ctx.config.interfaces[name].switchport);
      if (modelConfig.isPortChannel(name)) modelConfig.syncChannelMembers(ctx.config, name);
    });
    ctx.configChanged('config');
  }

  function render(order, lines) {
    return { section: 'interface', order: order, lines: function (ifc) { return ifc.switchport ? lines(ifc.switchport) : []; } };
  }

  function spec(id, syntax, help, noSyntax, hook, examples, run) {
    return { id: id, modes: MODES, scope: L2, altScope: { switchport: ROOT }, syntax: syntax, help: help, no: { syntax: noSyntax }, render: hook, examples: examples, examplesOn: 'switch', run: run };
  }

  var BASE = { switchport: 'Set switching mode characteristics' };
  function help(extra) { return Object.assign({}, BASE, extra); }

  return [
    spec('if.switchport.access.vlan', 'switchport access vlan <number(1-4094):id>',
      help({ access: 'Set access mode characteristics of the interface', vlan: 'Set VLAN when interface is in access mode', '<number(1-4094):id>': 'VLAN ID of the VLAN when this port is in access mode' }),
      'switchport access vlan',
      render(20, function (sp) { return sp.accessVlan === 1 ? [] : [' switchport access vlan ' + sp.accessVlan]; }),
      ['interface FastEthernet0/2\n switchport access vlan 10'],
      function (ctx) {
        var id = ctx.negated ? 1 : ctx.args.id;
        if (!vlan.exists(ctx.device, id)) {
          ctx.out.print('% Access VLAN does not exist. Creating vlan ' + id);
          vlan.database(ctx.device)[id] = { name: null };
        }
        each(ctx, function (sp) { sp.accessVlan = id; });
      }),

    spec('if.switchport.trunk.native', 'switchport trunk native vlan <number(1-4094):id>',
      help({ trunk: 'Set trunking characteristics of the interface', native: 'Set trunking native characteristics when interface is in trunking mode', vlan: 'Set native VLAN when interface is in trunking mode', '<number(1-4094):id>': 'VLAN ID of the native VLAN when this port is in trunking mode' }),
      'switchport trunk native vlan',
      render(21, function (sp) { return sp.nativeVlan === 1 ? [] : [' switchport trunk native vlan ' + sp.nativeVlan]; }),
      ['interface GigabitEthernet0/1\n switchport trunk native vlan 99'],
      function (ctx) {
        var id = ctx.negated ? 1 : ctx.args.id;
        each(ctx, function (sp) { sp.nativeVlan = id; });
      }),

    spec('if.switchport.trunk.allowed',
      'switchport trunk allowed vlan {add <word:list>|remove <word:list>|except <word:list>|all|none|<word:list>}:how',
      help({ trunk: 'Set trunking characteristics of the interface', allowed: 'Set allowed VLAN characteristics when interface is in trunking mode', vlan: 'Set allowed VLANs when interface is in trunking mode', add: 'add VLANs to the current list', remove: 'remove VLANs from the current list', except: 'all VLANs except the following', all: 'all VLANs', none: 'no VLANs', '<word:list>': 'VLAN IDs of the allowed VLANs when this port is in trunking mode' }),
      'switchport trunk allowed vlan',
      render(22, function (sp) {
        if (sp.allowed === null) return [];
        return [' switchport trunk allowed vlan ' + (sp.allowed.length ? vlan.formatList(sp.allowed) : 'none')];
      }),
      ['interface GigabitEthernet0/1\n switchport trunk allowed vlan 10,20-22'],
      function (ctx) {
        var how = ctx.args.how;
        var list = ctx.args.list === undefined ? [] : vlan.parseList(ctx.args.list);
        if (!list) { ctx.out.print('% Bad VLAN list'); return; }
        each(ctx, function (sp) {
          var all = [];
          if (how === 'add' || how === 'remove' || how === 'except') {
            for (var i = 1; i <= 4094; i++) all.push(i);
          }
          var current = sp.allowed === null ? all : sp.allowed;
          var next;
          if (ctx.negated || how === 'all') next = null;
          else if (how === 'none') next = [];
          else if (how === 'add') next = sp.allowed === null ? null : current.concat(list.filter(function (v) { return current.indexOf(v) === -1; })).sort(function (a, b) { return a - b; });
          else if (how === 'remove') next = current.filter(function (v) { return list.indexOf(v) === -1; });
          else if (how === 'except') next = all.filter(function (v) { return list.indexOf(v) === -1; });
          else next = list;
          sp.allowed = next && next.length === 4094 ? null : next;
        });
      }),

    spec('if.switchport.mode', 'switchport mode {access|trunk|dynamic {auto|desirable}:dynamic}:mode',
      help({ mode: 'Set trunking mode of the interface', access: 'Set trunking mode to ACCESS unconditionally', trunk: 'Set trunking mode to TRUNK unconditionally', dynamic: 'Set trunking mode to dynamically negotiate access or trunk mode', auto: 'Set trunking mode dynamic negotiation parameter to AUTO', desirable: 'Set trunking mode dynamic negotiation parameter to DESIRABLE' }),
      'switchport mode',
      render(23, function (sp) {
        if (sp.mode === null) return [];
        return [' switchport mode ' + (sp.mode === 'desirable' ? 'dynamic desirable' : sp.mode)];
      }),
      ['interface GigabitEthernet0/1\n switchport mode trunk'],
      function (ctx) {
        var mode = null;
        if (!ctx.negated) {
          var fixed = ctx.modeContext.interfaces.some(function (name) { return ctx.config.interfaces[name].switchport.nonegotiate; });
          if (ctx.args.dynamic && fixed) { ctx.out.print("Command rejected: Conflict between 'dynamic' and 'nonegotiate' status."); return; }
          if (ctx.args.dynamic) mode = ctx.args.dynamic === 'desirable' ? 'desirable' : null;
          else mode = ctx.args.mode;
        }
        each(ctx, function (sp) { sp.mode = mode; });
      }),

    spec('if.switchport.nonegotiate', 'switchport nonegotiate',
      help({ nonegotiate: 'Device will not engage in negotiation protocol on this interface' }),
      'switchport nonegotiate',
      render(24, function (sp) { return sp.nonegotiate ? [' switchport nonegotiate'] : []; }),
      ['interface GigabitEthernet0/1\n switchport mode trunk\n switchport nonegotiate'],
      function (ctx) {
        var dynamic = ctx.modeContext.interfaces.some(function (name) {
          var mode = ctx.config.interfaces[name].switchport.mode;
          return mode !== 'access' && mode !== 'trunk';
        });
        if (!ctx.negated && dynamic) { ctx.out.print("Command rejected: Conflict between 'nonegotiate' and 'dynamic' status."); return; }
        each(ctx, function (sp) { sp.nonegotiate = !ctx.negated; });
      }),
    spec('if.switchport.voice.vlan', 'switchport voice vlan <number(1-4094):id>',
      help({ voice: 'Set voice appliance attributes', vlan: 'Set VLAN when interface is in access mode', '<number(1-4094):id>': 'Vlan for voice traffic' }),
      'switchport voice vlan',
      render(25, function (sp) { return sp.voiceVlan ? [' switchport voice vlan ' + sp.voiceVlan] : []; }),
      ['interface FastEthernet0/2\n switchport access vlan 10\n switchport voice vlan 20'],
      function (ctx) { each(ctx, function (sp) { sp.voiceVlan = ctx.negated ? null : ctx.args.id; }); }),

    // Multilayer switches: "no switchport" turns the port into a routed port, "switchport" turns it back.
    {
      id: 'if.switchport.toggle', modes: MODES, scope: L2, altScope: { switchport: ROOT }, syntax: 'switchport',
      help: BASE, no: { syntax: 'switchport' },
      render: { section: 'interface', order: 2, lines: function (ifc) { return ifc.switchport === null ? [' no switchport'] : []; } },
      examples: ['interface FastEthernet0/3\n no switchport\n ip address 10.0.0.1 255.255.255.0'],
      examplesOn: 'l3',
      run: function (ctx) {
        if (!ctx.profile.l3) { ctx.out.print('% Incomplete command.'); return; }
        ctx.modeContext.interfaces.forEach(function (name) {
          var cfg = ctx.config.interfaces[name];
          if (ctx.negated) cfg.switchport = null;
          else if (!cfg.switchport) { cfg.switchport = modelConfig.defaultSwitchport(); cfg.ip = null; }
          if (modelConfig.isPortChannel(name)) modelConfig.syncChannelMembers(ctx.config, name); // the members follow their Port-channel
        });
        ctx.configChanged('config');
      }
    }
  ];
});
