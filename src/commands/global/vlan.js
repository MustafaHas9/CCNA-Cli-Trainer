// src/commands/global/vlan.js — "[no] vlan <id>" and, in VLAN mode, "name". [P4-04]
CT.define('commands/global/vlan', ['model/vlan', 'model/vtp'], function (vlan, vtp) {
  'use strict';

  var SWITCH = { deviceKinds: ['switch'] };
  function now(ctx) { return ctx.clock ? ctx.clock.now() : 0; } // no clock while a saved config replays

  return [
    {
      id: 'global.vlan',
      modes: ['global-config'],
      scope: SWITCH,
      syntax: 'vlan <number(1-4094):id>',
      help: { vlan: 'Vlan commands', '<number(1-4094):id>': 'ISL VLAN IDs 1-4094' },
      no: { syntax: 'vlan <number(1-4094):id>' },
      run: function (ctx) {
        var id = ctx.args.id;
        var db = vlan.database(ctx.device);
        var builtIn = id === 1 || vlan.RESERVED.indexOf(id) !== -1;
        if (vtp.state(ctx.device).mode === 'client') { ctx.out.print('VTP VLAN configuration not allowed when device is in CLIENT mode.'); return; }
        if (ctx.negated) {
          if (builtIn) { ctx.out.print('%Default VLAN ' + id + ' may not be deleted.'); return; }
          if (db[id]) vtp.changed(ctx.device, now(ctx));
          delete db[id];
          ctx.configChanged('config');
          return;
        }
        if (!builtIn && !db[id]) { db[id] = { name: null }; vtp.changed(ctx.device, now(ctx)); }
        ctx.enterMode('config-vlan', { vlan: id });
        ctx.configChanged('config');
      }
    },
    {
      id: 'vlan.name',
      modes: ['config-vlan'],
      syntax: 'name <word:name>',
      help: { name: 'Ascii name of the VLAN', '<word:name>': 'The ascii name for the VLAN' },
      no: { syntax: 'name' },
      run: function (ctx) {
        var id = ctx.modeContext.vlan;
        var entry = vlan.database(ctx.device)[id];
        if (!entry) { ctx.out.print('%Default VLAN ' + id + ' may not have its name changed.'); return; }
        if (vtp.state(ctx.device).mode === 'client') { ctx.out.print('VTP VLAN configuration not allowed when device is in CLIENT mode.'); return; }
        entry.name = ctx.negated ? null : ctx.args.name.slice(0, 32);
        vtp.changed(ctx.device, now(ctx));
        ctx.configChanged('config');
      }
    }
  ];
});
