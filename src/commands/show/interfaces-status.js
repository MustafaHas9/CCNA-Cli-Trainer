// src/commands/show/interfaces-status.js — "show interfaces status" (2960): one row per front-panel port (IOS-BEHAVIOR §14.7). [P2-05]
CT.define('commands/show/interfaces-status', ['util/text', 'model/config', 'model/ifname'], function (text, modelConfig, ifname) {
  'use strict';

  var WIDTHS = [10, 19, 13, 11]; // field widths 9, 18, 12, 10 plus the separating space

  function row(port, name, status, vlan, duplex, speed, type) {
    return text.columns([port, name, status, vlan], WIDTHS) + text.padLeft(duplex, 6) + ' ' + text.padLeft(speed, 6) + ' ' + type;
  }

  // Connected ports show what was negotiated ("a-" when auto); the rest show what is configured.
  function duplexSpeed(ifc, derived) {
    if (derived.oper) {
      return {
        duplex: (derived.oper.duplexAuto ? 'a-' : '') + derived.oper.duplex,
        speed: (derived.oper.speedAuto ? 'a-' : '') + derived.oper.speed
      };
    }
    return { duplex: ifc.duplex, speed: String(ifc.speed) };
  }

  return {
    id: 'show.interfaces.status',
    modes: ['user-exec', 'priv-exec'],
    // Only this keyword is switch-only; the shared keywords before it must stay visible on a router.
    altScope: { 'status': { deviceKinds: ['switch'] } },
    syntax: 'show interfaces status',
    pipe: true,
    help: { status: 'Display interface line status' },
    run: function (ctx) {
      var lines = [row('Port', 'Name', 'Status', 'Vlan', 'Duplex', 'Speed', 'Type')];
      modelConfig.listInterfaceNames(ctx.profile).forEach(function (name) {
        var typeDef = modelConfig.typeDefForName(name, ctx.profile);
        if (typeDef.virtual) return;
        var ifc = ctx.config.interfaces[name];
        var derived = ctx.lab.iface(name);
        var ds = duplexSpeed(ifc, derived);
        lines.push(row(ifname.short(name, ctx.profile), (ifc.description || '').slice(0, 18), derived.portStatus,
          ifc.switchport && ctx.lab.portMode(name) === 'trunk' ? 'trunk' : String(ifc.switchport ? ifc.switchport.accessVlan : 1),
          ds.duplex, ds.speed, typeDef.speeds.join('/') + 'BaseTX'));
      });
      modelConfig.interfaceNames(ctx.profile, ctx.config).filter(modelConfig.isPortChannel).forEach(function (name) {
        var derived = ctx.lab.iface(name);
        var up = derived.protocol === 'up';
        lines.push(row(ifname.short(name, ctx.profile), (ctx.config.interfaces[name].description || '').slice(0, 18), derived.portStatus,
          up && ctx.lab.portMode(name) === 'trunk' ? 'trunk' : String(ctx.config.interfaces[name].switchport.accessVlan),
          up ? 'a-full' : 'auto', up ? 'a-' + derived.oper.speed : 'auto', ''));
      });
      ctx.out.lines(lines);
    }
  };
});
