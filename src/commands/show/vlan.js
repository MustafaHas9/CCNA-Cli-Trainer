// src/commands/show/vlan.js — "show vlan brief" and "show interfaces trunk". [P4-04]
CT.define('commands/show/vlan', ['model/vlan', 'util/text', 'model/config', 'model/ifname'], function (vlan, text, modelConfig, ifname) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var RESERVED_NAMES = { 1002: 'fddi-default', 1003: 'token-ring-default', 1004: 'fddinet-default', 1005: 'trnet-default' };

  function ports(ctx) {
    var bundled = ctx.lab.etherchannel().portToGroup;
    return modelConfig.interfaceNames(ctx.profile, ctx.config).filter(function (n) { return ctx.config.interfaces[n].switchport && !bundled[n]; });
  }

  function brief(ctx) {
    var access = {};
    ports(ctx).forEach(function (name) {
      if (ctx.lab.portMode(name) === 'trunk') return;
      var id = ctx.config.interfaces[name].switchport.accessVlan;
      (access[id] || (access[id] = [])).push(ifname.short(name, ctx.profile));
    });
    function row(id, name, status, list) { return text.columns([String(id), name, status], [5, 33, 10]) + list; }
    var lines = ['', row('VLAN', 'Name', 'Status', 'Ports'),
      '---- -------------------------------- --------- -------------------------------'];
    vlan.ids(ctx.device).forEach(function (id) {
      var members = access[id] || [];
      var chunks = [];
      for (var i = 0; i < members.length; i += 4) chunks.push(members.slice(i, i + 4).join(', '));
      lines.push(row(id, vlan.nameOf(ctx.device, id), 'active', chunks[0] || ''));
      chunks.slice(1).forEach(function (c) { lines.push(new Array(49).join(' ') + c); });
    });
    vlan.RESERVED.forEach(function (id) { lines.push(row(id, RESERVED_NAMES[id], 'act/unsup', '')); });
    ctx.out.lines(lines);
  }

  function trunks(ctx) {
    var list = ports(ctx).filter(function (name) {
      return ctx.lab.iface(name).protocol === 'up' && ctx.lab.portMode(name) === 'trunk';
    });
    if (!list.length) return;
    function sp(name) { return ctx.config.interfaces[name].switchport; }
    function short(name) { return ifname.short(name, ctx.profile); }
    function section(title, value) {
      ctx.out.print(text.padRight('Port', 12) + title);
      list.forEach(function (name) { ctx.out.print(text.padRight(short(name), 12) + value(name)); });
    }
    ctx.out.print(text.columns(['Port', 'Mode', 'Encapsulation', 'Status'], [12, 17, 15, 14]) + 'Native vlan');
    list.forEach(function (name) {
      var mode = sp(name).mode === 'trunk' ? 'on' : (sp(name).mode === 'desirable' ? 'desirable' : 'auto');
      var encapsulation = sp(name).mode === 'trunk' ? '802.1q' : 'n-802.1q';
      ctx.out.print(text.columns([short(name), mode, encapsulation, 'trunking'], [12, 17, 15, 14]) + sp(name).nativeVlan);
    });
    function active(name) {
      return vlan.formatList(vlan.ids(ctx.device).filter(function (id) { return vlan.allows(sp(name), id); }));
    }
    ctx.out.print('');
    section('Vlans allowed on trunk', function (name) { return vlan.formatList(sp(name).allowed); });
    ctx.out.print('');
    section('Vlans allowed and active in management domain', active);
    ctx.out.print('');
    section('Vlans in spanning tree forwarding state and not pruned', function (name) {
      return vlan.formatList(vlan.ids(ctx.device).filter(function (id) {
        if (!vlan.allows(sp(name), id)) return false;
        var tree = ctx.lab.stpInstance(id);
        return !tree || !tree.ports.some(function (p) { return p.name === name && p.role === 'Altn'; });
      }));
    });
    ctx.out.print('');
  }

  function switchport(ctx, name) {
    var sp = ctx.config.interfaces[name].switchport;
    var up = ctx.lab.iface(name).protocol === 'up';
    var trunk = up && ctx.lab.portMode(name) === 'trunk';
    var admin = { access: 'static access', trunk: 'trunk', desirable: 'dynamic desirable' }[sp.mode] || 'dynamic auto';
    function named(id) { return id + ' (' + (vlan.exists(ctx.device, id) ? vlan.nameOf(ctx.device, id) : 'Inactive') + ')'; }
    return [
      'Name: ' + ifname.short(name, ctx.profile),
      'Switchport: Enabled',
      'Administrative Mode: ' + admin,
      'Operational Mode: ' + (!up ? 'down' : (trunk ? 'trunk' : 'static access')),
      'Administrative Trunking Encapsulation: dot1q'
    ].concat(up ? ['Operational Trunking Encapsulation: ' + (trunk ? 'dot1q' : 'native')] : [], [
      'Negotiation of Trunking: ' + (sp.mode === 'access' || sp.nonegotiate ? 'Off' : 'On'),
      'Access Mode VLAN: ' + named(sp.accessVlan),
      'Trunking Native Mode VLAN: ' + named(sp.nativeVlan),
      'Administrative Native VLAN tagging: enabled',
      'Voice VLAN: ' + (sp.voiceVlan ? named(sp.voiceVlan).replace(/\((.*)\)$/, function (m, n) { return n === 'Inactive' ? '(Inactive)' : '(VLAN' + ('0000' + sp.voiceVlan).slice(-4) + ')'; }) : 'none'),
      'Trunking VLANs Enabled: ' + (sp.allowed === null ? 'ALL' : vlan.formatList(sp.allowed)),
      'Pruning VLANs Enabled: 2-1001',
      'Capture Mode Disabled',
      'Capture VLANs Allowed: ALL',
      'Protected: false',
      'Appliance trust: none'
    ]);
  }

  return [
    {
      id: 'show.interfaces.switchport', modes: MODES, altScope: { switchport: { deviceKinds: ['switch'] } },
      syntax: 'show interfaces [<interface:if>] switchport', pipe: true,
      help: { switchport: 'Show interface switchport information' },
      run: function (ctx) {
        var names = ctx.args.if ? [ctx.args.if] : ports(ctx);
        if (!ctx.config.interfaces[names[0]] || !ctx.config.interfaces[names[0]].switchport) {
          ctx.out.print("% Invalid input detected at '^' marker.");
          return;
        }
        var lines = [];
        names.forEach(function (name, i) { lines = lines.concat(i ? [''] : [], switchport(ctx, name)); });
        ctx.out.lines(lines);
      }
    },
    {
      id: 'show.vlan.brief', modes: MODES, scope: null, altScope: { vlan: { deviceKinds: ['switch'] } }, syntax: 'show vlan brief', pipe: true,
      help: { vlan: 'VTP VLAN status', brief: 'VTP all VLAN status in brief' }, run: brief
    },
    {
      id: 'show.interfaces.trunk', modes: MODES, altScope: { trunk: { deviceKinds: ['switch'] } }, syntax: 'show interfaces trunk', pipe: true,
      help: { trunk: 'Show interface trunk information' }, run: trunks
    }
  ];
});
