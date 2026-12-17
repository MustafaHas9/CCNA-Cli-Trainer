// src/commands/interface/access-group.js — "ip access-group {name | number} {in | out}": filter the packets crossing a port. [P4-09]
CT.define('commands/interface/access-group', [], function () {
  'use strict';

  return {
    id: 'if.ip.access-group',
    modes: ['config-if', 'config-if-range'],
    scope: { ifKinds: ['routed', 'svi', 'subif', 'loopback'] }, // the shared ip keyword, as in ip-address
    altScope: { ip: { ifKinds: ['routed', 'svi', 'subif', 'loopback', 'l2'] }, 'access-group': { ifKinds: ['routed', 'subif', 'svi'], needL3For: ['svi'] } },
    syntax: 'ip access-group <word:name> {in|out}:dir',
    help: {
      ip: 'Interface Internet Protocol config commands', 'access-group': 'Specify access control for packets',
      '<word:name>': 'IP access list (standard or extended)', in: 'inbound packets', out: 'outbound packets'
    },
    no: { syntax: 'ip access-group [<word:name> {in|out}:dir]' },
    render: {
      section: 'interface',
      order: 41,
      lines: function (ifc) {
        var g = ifc.accessGroup;
        if (!g) return [];
        var out = [];
        if (g.in) out.push(' ip access-group ' + g.in + ' in');
        if (g.out) out.push(' ip access-group ' + g.out + ' out');
        return out;
      }
    },
    examples: ['interface GigabitEthernet0/0\n ip access-group 101 in\n ip access-group BLOCK out'],
    run: function (ctx) {
      var dir = ctx.args.dir;
      ctx.modeContext.interfaces.forEach(function (name) {
        var g = ctx.config.interfaces[name].accessGroup;
        if (!g) return;
        if (ctx.negated) {
          if (dir) g[dir] = null; else { g.in = null; g.out = null; }
        } else {
          g[dir] = ctx.args.name;
        }
      });
      ctx.configChanged('config');
    }
  };
});
