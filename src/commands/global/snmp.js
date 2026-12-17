// src/commands/global/snmp.js — "snmp-server community|location|contact|host|enable traps". [P4-12]
CT.define('commands/global/snmp', [], function () {
  'use strict';
  var HELP = {
    'snmp-server': 'Modify SNMP engine parameters', community: 'Enable SNMP; set community string and access privileges', '<word:name>': 'SNMP community string',
    ro: 'Read-only access with this community string', rw: 'Read-write access with this community string', '<word:acl>': 'Std IP accesslist allowing access with this community string',
    location: 'Text for mib object sysLocation', contact: 'Text for mib Object sysContact', '<line:text>': 'text', host: 'Specify hosts to receive SNMP notifications',
    '<ipv4:addr>': 'IP address of SNMP notification host', '<word:community>': 'SNMPv1/v2c community string', enable: 'Enable SNMP Traps or Informs', traps: 'Enable SNMP Traps'
  };

  function lines(tree) {
    var s = tree.snmp, out = [];
    s.communities.forEach(function (c) { out.push('snmp-server community ' + c.name + ' ' + c.mode + (c.acl ? ' ' + c.acl : '')); });
    if (s.location) out.push('snmp-server location ' + s.location);
    if (s.contact) out.push('snmp-server contact ' + s.contact);
    if (s.traps) out.push('snmp-server enable traps');
    s.hosts.forEach(function (h) { out.push('snmp-server host ' + h.addr + ' ' + h.community); });
    return out;
  }

  function textSpec(key) {
    return {
      id: 'global.snmp.' + key, modes: ['global-config'], syntax: 'snmp-server ' + key + ' <line:text>', help: HELP, no: { syntax: 'snmp-server ' + key + ' [<line:text>]' },
      run: function (ctx) { ctx.config.snmp[key] = ctx.negated ? null : ctx.args.text; ctx.configChanged('config'); }
    };
  }

  return [
    {
      id: 'global.snmp.community', modes: ['global-config'], syntax: 'snmp-server community <word:name> {ro|rw}:mode [<word:acl>]', help: HELP, no: { syntax: 'snmp-server community <word:name>' },
      render: { section: 'mgmt', order: 50, lines: lines },
      examples: ['snmp-server community public RO', 'snmp-server community secret RW 10', 'snmp-server location Building 1', 'snmp-server contact admin@lab.local', 'snmp-server enable traps', 'snmp-server host 10.1.1.100 public'],
      run: function (ctx) {
        var list = ctx.config.snmp.communities, at = list.findIndex(function (c) { return c.name === ctx.args.name; });
        if (ctx.negated) {
          if (at === -1) { ctx.out.print('% Community does not exist'); return; }
          list.splice(at, 1);
        } else {
          var entry = { name: ctx.args.name, mode: String(ctx.args.mode).toUpperCase(), acl: ctx.args.acl || null };
          if (at === -1) list.push(entry); else list[at] = entry;
        }
        ctx.configChanged('config');
      }
    },
    textSpec('location'),
    textSpec('contact'),
    {
      id: 'global.snmp.host', modes: ['global-config'], syntax: 'snmp-server host <ipv4:addr> <word:community>', help: HELP, no: { syntax: 'snmp-server host <ipv4:addr> [<word:community>]' },
      run: function (ctx) {
        var hosts = ctx.config.snmp.hosts, at = hosts.findIndex(function (h) { return h.addr === ctx.args.addr; });
        if (ctx.negated) { if (at !== -1) hosts.splice(at, 1); } else if (at === -1) hosts.push({ addr: ctx.args.addr, community: ctx.args.community }); else hosts[at].community = ctx.args.community;
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.snmp.traps', modes: ['global-config'], syntax: 'snmp-server enable traps', help: HELP, no: { syntax: 'snmp-server enable traps' },
      run: function (ctx) { ctx.config.snmp.traps = !ctx.negated; ctx.configChanged('config'); }
    }
  ];
});