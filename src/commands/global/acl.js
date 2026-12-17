// src/commands/global/acl.js — "access-list" (numbered), "ip access-list" (named) and the commands of the named list modes. [P4-09]
CT.define('commands/global/acl', ['model/acl'], function (acl) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var INVALID = "% Invalid input detected at '^' marker.";

  var HELP = {
    permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', '<line:text>': 'Comment up to 100 characters',
    any: 'Any host', host: 'A single host address', log: 'Log matches against this entry',
    '<ipv4:shost>': 'Host address', '<ipv4:snet>': 'Source address', '<ipv4:swild>': 'Source wildcard bits',
    '<ipv4:dhost>': 'Host address', '<ipv4:dnet>': 'Destination address', '<ipv4:dwild>': 'Destination wildcard bits',
    ip: 'Any Internet Protocol', icmp: 'Internet Control Message Protocol', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol',
    eq: 'Match only packets on a given port number', neq: 'Match only packets not on a given port number',
    gt: 'Match only packets with a greater port number', lt: 'Match only packets with a lower port number', range: 'Match only packets in the range of port numbers',
    '<word:sport>': 'Port number', '<word:sport2>': 'Port number', '<word:dport>': 'Port number', '<word:dport2>': 'Port number',
    established: 'Match established connections', echo: 'Echo (ping)', 'echo-reply': 'Echo reply', unreachable: 'Destination unreachable', 'time-exceeded': 'TTL exceeded',
    '<number(1-2147483647):seq>': 'Sequence Number'
  };
  function help(extra) { return Object.assign({}, HELP, extra); }

  var STD_SRC = '{any|host <ipv4:shost>|<ipv4:snet> [<ipv4:swild>]}:src';
  var EXT_SRC = '{any|host <ipv4:shost>|<ipv4:snet> <ipv4:swild>}:src';
  var EXT_DST = '{any|host <ipv4:dhost>|<ipv4:dnet> <ipv4:dwild>}:dst';
  var SPORT = '[{eq <word:sport>|neq <word:sport>|gt <word:sport>|lt <word:sport>|range <word:sport> <word:sport2>}:sop]';
  var TAIL = '[{eq <word:dport>|neq <word:dport>|gt <word:dport>|lt <word:dport>|range <word:dport> <word:dport2>|established|echo|echo-reply|unreachable|time-exceeded}:tail]';
  var STD_BODY = '{permit|deny}:action ' + STD_SRC + ' [{log}:log]';
  var EXT_BODY = '{permit|deny}:action {ip|icmp|tcp|udp}:proto ' + EXT_SRC + ' ' + SPORT + ' ' + EXT_DST + ' ' + TAIL + ' [{log}:log]';
  var NUM = '<number(1-2699):num>';

  // ---- building an entry from the parsed arguments ----

  function address(args, which, standard) {
    var how = args[which === 's' ? 'src' : 'dst'];
    if (how === 'any') return { any: true };
    if (how === 'host') return { host: args[which + 'host'] };
    var wild = args[which + 'wild'] || '0.0.0.0';
    if (wild === '0.0.0.0') return { host: args[which + 'net'] };
    if (wild === '255.255.255.255') return { any: true };
    return { net: args[which + 'net'], wild: wild };
  }

  function port(proto, op, first, second) {
    var a = acl.portNumber(first);
    var b = second === undefined ? 0 : acl.portNumber(second);
    if (a === null || b === null) return false;
    return { op: op, a: a, b: b };
  }

  // -> an entry, or null after the error was printed.
  function buildEntry(ctx, kind) {
    var a = ctx.args;
    var entry = { seq: a.seq === undefined ? null : a.seq, action: a.action, log: !!a.log };
    entry.src = address(a, 's', kind === 'standard');
    if (kind === 'standard') {
      entry.proto = null; entry.dst = null; entry.sport = null; entry.dport = null; entry.icmp = null; entry.established = false;
      return entry;
    }
    entry.proto = a.proto;
    entry.dst = address(a, 'd', false);
    entry.sport = null; entry.dport = null; entry.icmp = null; entry.established = false;
    var portProto = a.proto === 'tcp' || a.proto === 'udp';
    if (a.sop) {
      var s = portProto ? port(a.proto, a.sop, a.sport, a.sop === 'range' ? a.sport2 : undefined) : false;
      if (!s) { ctx.out.print(INVALID); return null; }
      entry.sport = s;
    }
    if (a.tail === 'established') {
      if (a.proto !== 'tcp') { ctx.out.print(INVALID); return null; }
      entry.established = true;
    } else if (a.tail === 'eq' || a.tail === 'neq' || a.tail === 'gt' || a.tail === 'lt' || a.tail === 'range') {
      var d = portProto ? port(a.proto, a.tail, a.dport, a.tail === 'range' ? a.dport2 : undefined) : false;
      if (!d) { ctx.out.print(INVALID); return null; }
      entry.dport = d;
    } else if (a.tail) {
      if (a.proto !== 'icmp') { ctx.out.print(INVALID); return null; }
      entry.icmp = a.tail;
    }
    return entry;
  }

  function changed(ctx) { ctx.configChanged('config'); }

  function ensure(ctx, name, kind) {
    var list = ctx.config.acls;
    var found = acl.find(ctx.config, name);
    if (found) return found.type === kind ? found : null;
    found = { name: name, type: kind, entries: [] };
    list.push(found);
    return found;
  }

  // ---- numbered lists ----

  function numbered(kind) {
    return function (ctx) {
      var n = ctx.args.num;
      if (ctx.negated) {
        var name = String(n);
        if (!acl.find(ctx.config, name)) return;
        ctx.config.acls = ctx.config.acls.filter(function (x) { return x.name !== name; });
        changed(ctx);
        return;
      }
      if (acl.kindOfNumber(n) !== kind) { ctx.out.print(INVALID); return; }
      var entry = buildEntry(ctx, kind);
      if (!entry) return;
      var list = ensure(ctx, String(n), kind);
      acl.insert(list, entry);
      changed(ctx);
    };
  }

  function numberedRemark(ctx) {
    var n = ctx.args.num;
    var kind = acl.kindOfNumber(n);
    if (!kind) { ctx.out.print(INVALID); return; }
    var list = ensure(ctx, String(n), kind);
    acl.insert(list, { seq: null, remark: ctx.args.text.slice(0, 100) });
    changed(ctx);
  }

  // ---- named lists ----

  function enterNamed(ctx) {
    var kind = ctx.args.kind;
    var name = ctx.args.name;
    if (ctx.negated) {
      if (!acl.find(ctx.config, name)) return;
      ctx.config.acls = ctx.config.acls.filter(function (x) { return x.name !== name; });
      changed(ctx);
      return;
    }
    if (acl.isNumbered(name) && acl.kindOfNumber(parseInt(name, 10)) !== kind) { ctx.out.print(INVALID); return; }
    var list = ensure(ctx, name, kind);
    if (!list) { ctx.out.print('% Access-list type different from existing list ' + name); return; }
    changed(ctx);
    ctx.enterMode(kind === 'standard' ? 'config-std-nacl' : 'config-ext-nacl', { acl: name });
  }

  function currentList(ctx) { return acl.find(ctx.config, ctx.modeContext.acl); }

  function namedEntry(kind) {
    return function (ctx) {
      var list = currentList(ctx);
      if (!list) return;
      if (ctx.negated) {
        var before = list.entries.length;
        list.entries = list.entries.filter(function (e) { return e.seq !== ctx.args.seq; });
        if (list.entries.length === before) ctx.out.print('% Invalid sequence number');
        else changed(ctx);
        return;
      }
      var entry = buildEntry(ctx, kind);
      if (!entry) return;
      if (!acl.insert(list, entry)) { ctx.out.print('% Duplicate sequence number'); return; }
      changed(ctx);
    };
  }

  function namedRemark(ctx) {
    var list = currentList(ctx);
    if (!list) return;
    acl.insert(list, { seq: null, remark: ctx.args.text.slice(0, 100) });
    changed(ctx);
  }

  var EXAMPLES = [
    'access-list 10 permit 192.168.1.0 0.0.0.255\naccess-list 10 deny any',
    'access-list 110 remark block web\naccess-list 110 deny tcp any host 10.0.0.1 eq www\naccess-list 110 permit icmp any any echo\naccess-list 110 permit ip any any',
    'ip access-list extended WEB\n permit tcp 10.0.0.0 0.0.0.255 any range 20 21\n deny udp any eq domain any log\n permit ip any any',
    'ip access-list standard MGMT\n remark admin hosts\n permit host 10.1.1.1\n deny any log'
  ];

  return [
    {
      id: 'global.access-list.standard', modes: ['global-config'], altScope: { 'access-list': ROUTER },
      syntax: 'access-list ' + NUM + ' ' + STD_BODY,
      help: help({ 'access-list': 'Add an access list entry', '<number(1-2699):num>': 'IP access list number' }),
      no: { syntax: 'access-list ' + NUM },
      render: { section: 'acls', order: 10, lines: acl.configLines },
      examples: EXAMPLES,
      run: numbered('standard')
    },
    {
      id: 'global.access-list.extended', modes: ['global-config'], altScope: { 'access-list': ROUTER },
      syntax: 'access-list ' + NUM + ' ' + EXT_BODY,
      help: help({ 'access-list': 'Add an access list entry', '<number(1-2699):num>': 'IP access list number' }),
      run: numbered('extended')
    },
    {
      id: 'global.access-list.remark', modes: ['global-config'], altScope: { 'access-list': ROUTER },
      syntax: 'access-list ' + NUM + ' remark <line:text>',
      help: help({ 'access-list': 'Add an access list entry', '<number(1-2699):num>': 'IP access list number' }),
      run: numberedRemark
    },
    {
      id: 'global.ip.access-list', modes: ['global-config'], altScope: { 'access-list': ROUTER },
      syntax: 'ip access-list {standard|extended}:kind <word:name>',
      help: {
        ip: 'Global IP configuration subcommands', 'access-list': 'Named access-list', standard: 'Standard Access List', extended: 'Extended Access List',
        '<word:name>': 'Access-list name'
      },
      no: { syntax: 'ip access-list {standard|extended}:kind <word:name>' },
      run: enterNamed
    },
    {
      id: 'nacl.std.entry', modes: ['config-std-nacl'],
      syntax: '[<number(1-2147483647):seq>] ' + STD_BODY,
      help: help({}),
      no: { syntax: '<number(1-2147483647):seq>' },
      run: namedEntry('standard')
    },
    {
      id: 'nacl.ext.entry', modes: ['config-ext-nacl'],
      syntax: '[<number(1-2147483647):seq>] ' + EXT_BODY,
      help: help({}),
      no: { syntax: '<number(1-2147483647):seq>' },
      run: namedEntry('extended')
    },
    {
      id: 'nacl.remark', modes: ['config-std-nacl', 'config-ext-nacl'],
      syntax: 'remark <line:text>', help: help({}),
      run: namedRemark
    }
  ];
});
