// src/commands/global/aaa-servers.js — "tacacs server", "radius server" and the older "tacacs-server host" / "radius-server host" commands. [P4-21]
CT.define('commands/global/aaa-servers', [], function () {
  'use strict';

  var GLOBAL = ['global-config'];
  var T_MODE = ['config-server-tacacs'];
  var R_MODE = ['config-radius-server'];
  var SCOPE = { deviceKinds: ['router', 'switch'] };

  function changed(ctx) { ctx.configChanged('config'); }
  function server(ctx, kind) { return ctx.config.aaa[kind].filter(function (s) { return s.name === ctx.modeContext.server; })[0]; }
  function keyText(key) { return key.type === 0 ? key.value : key.type + ' ' + key.value; }
  // "key cisco", "key 0 cisco" or "key 7 0822455D0A16": -> { type, value } or null when empty.
  function parseKey(text) {
    var m = /^([067])\s+(\S.*)$/.exec(String(text).trim());
    if (m) return { type: Number(m[1]), value: m[2] };
    return text.trim() ? { type: 0, value: text.trim() } : null;
  }

  function lines(tree) {
    var out = [];
    tree.aaa.tacacs.forEach(function (s) {
      if (s.name === null) { out.push('tacacs-server host ' + s.address + (s.key ? ' key ' + keyText(s.key) : '')); return; }
      out.push('tacacs server ' + s.name);
      if (s.address) out.push(' address ipv4 ' + s.address);
      if (s.port) out.push(' port ' + s.port);
      if (s.timeout) out.push(' timeout ' + s.timeout);
      if (s.key) out.push(' key ' + keyText(s.key));
    });
    tree.aaa.radius.forEach(function (s) {
      if (s.name === null) { out.push('radius-server host ' + s.address + ' auth-port ' + s.authPort + ' acct-port ' + s.acctPort + (s.key ? ' key ' + keyText(s.key) : '')); return; }
      out.push('radius server ' + s.name);
      if (s.address) out.push(' address ipv4 ' + s.address + ' auth-port ' + s.authPort + ' acct-port ' + s.acctPort);
      if (s.timeout) out.push(' timeout ' + s.timeout);
      if (s.key) out.push(' key ' + keyText(s.key));
    });
    return out;
  }

  function enter(kind, mode, label) {
    return function (ctx) {
      var name = ctx.args.name;
      var list = ctx.config.aaa[kind];
      if (ctx.negated) { ctx.config.aaa[kind] = list.filter(function (s) { return s.name !== name; }); changed(ctx); return; }
      if (!list.some(function (s) { return s.name === name; })) {
        list.push(kind === 'tacacs' ? { name: name, address: null, key: null, port: null, timeout: null } : { name: name, address: null, authPort: 1645, acctPort: 1646, key: null, timeout: null });
        changed(ctx);
      }
      ctx.enterMode(mode, { server: name });
    };
  }

  var H_KEY = { key: 'per-server encryption key', '<line:value>': 'The UNENCRYPTED (cleartext) server key, or "0 key", "7 hidden-key"' };
  var H_ADDR = { address: 'Specify the radius/tacacs server address', ipv4: 'Configure IPv4 address', '<ipv4:ip>': 'IPv4 address or Hostname for radius/tacacs server' };

  return [
    {
      id: 'global.tacacs.server', modes: GLOBAL, scope: SCOPE, syntax: 'tacacs server <word:name>',
      help: { tacacs: 'Configure TACACS+ server', server: 'Specify TACACS+ server', '<word:name>': 'Name for the tacacs server configuration' },
      no: { syntax: 'tacacs server <word:name>' },
      render: { section: 'mgmt', order: 5, lines: lines },
      examples: ['tacacs server TAC1\n address ipv4 10.0.0.5\n key cisco123\n timeout 5\n port 49\nradius server RAD1\n address ipv4 10.0.0.6 auth-port 1812 acct-port 1813\n key 0 radkey\n timeout 3\ntacacs-server host 10.0.0.7 key oldkey\nradius-server host 10.0.0.8 auth-port 1812 acct-port 1813 key oldrad'],
      run: enter('tacacs', 'config-server-tacacs')
    },
    {
      id: 'global.radius.server', modes: GLOBAL, scope: SCOPE, syntax: 'radius server <word:name>',
      help: { radius: 'Configure RADIUS server', server: 'Specify RADIUS server', '<word:name>': 'Name for the radius server configuration' },
      no: { syntax: 'radius server <word:name>' },
      run: enter('radius', 'config-radius-server')
    },
    {
      id: 'global.tacacs-server.host', modes: GLOBAL, scope: SCOPE, syntax: 'tacacs-server host <ipv4:ip> [key <line:key>]',
      help: { 'tacacs-server': 'Modify TACACS query parameters', host: 'Specify a TACACS server', '<ipv4:ip>': 'IP address of TACACS server', key: 'per-server encryption key (overrides default)', '<line:key>': 'The UNENCRYPTED (cleartext) server key' },
      no: { syntax: 'tacacs-server host <ipv4:ip>' },
      run: function (ctx) {
        var list = ctx.config.aaa.tacacs;
        var at = list.findIndex(function (s) { return s.name === null && s.address === ctx.args.ip; });
        if (ctx.negated) { if (at !== -1) list.splice(at, 1); changed(ctx); return; }
        var entry = { name: null, address: ctx.args.ip, key: ctx.args.key ? parseKey(ctx.args.key) : null, port: null, timeout: null };
        if (at === -1) list.push(entry); else list[at] = entry;
        changed(ctx);
      }
    },
    {
      id: 'global.radius-server.host', modes: GLOBAL, scope: SCOPE,
      syntax: 'radius-server host <ipv4:ip> [auth-port <number(0-65535):auth>] [acct-port <number(0-65535):acct>] [key <line:key>]',
      help: { 'radius-server': 'Modify Radius query parameters', host: 'Specify a RADIUS server', '<ipv4:ip>': 'IP address of RADIUS server', 'auth-port': 'UDP port for RADIUS authentication server (default is 1645)', '<number(0-65535):auth>': 'Authentication port number',
        'acct-port': 'UDP port for RADIUS accounting server (default is 1646)', '<number(0-65535):acct>': 'Accounting port number', key: 'per-server encryption key (overrides default)', '<line:key>': 'The UNENCRYPTED (cleartext) server key' },
      no: { syntax: 'radius-server host <ipv4:ip>' },
      run: function (ctx) {
        var list = ctx.config.aaa.radius;
        var a = ctx.args;
        var at = list.findIndex(function (s) { return s.name === null && s.address === a.ip; });
        if (ctx.negated) { if (at !== -1) list.splice(at, 1); changed(ctx); return; }
        var entry = { name: null, address: a.ip, authPort: a.auth === undefined ? 1645 : Number(a.auth), acctPort: a.acct === undefined ? 1646 : Number(a.acct), key: a.key ? parseKey(a.key) : null, timeout: null };
        if (at === -1) list.push(entry); else list[at] = entry;
        changed(ctx);
      }
    },

    { id: 'tacacs.address', modes: T_MODE, syntax: 'address ipv4 <ipv4:ip>', help: Object.assign({}, H_ADDR), no: { syntax: 'address' },
      run: function (ctx) { server(ctx, 'tacacs').address = ctx.negated ? null : ctx.args.ip; changed(ctx); } },
    { id: 'tacacs.key', modes: T_MODE, syntax: 'key <line:key>', help: { key: H_KEY.key, '<line:key>': H_KEY['<line:value>'] }, no: { syntax: 'key' },
      run: function (ctx) { server(ctx, 'tacacs').key = ctx.negated ? null : parseKey(ctx.args.key); changed(ctx); } },
    { id: 'tacacs.timeout', modes: T_MODE, syntax: 'timeout <number(1-1000):seconds>', help: { timeout: 'Time to wait for this TACACS server to reply (overrides default)', '<number(1-1000):seconds>': 'Wait time (default 5 seconds)' }, no: { syntax: 'timeout' },
      run: function (ctx) { server(ctx, 'tacacs').timeout = ctx.negated ? null : Number(ctx.args.seconds); changed(ctx); } },
    { id: 'tacacs.port', modes: T_MODE, syntax: 'port <number(1-65535):port>', help: { port: 'TCP port for TACACS+ server (default is 49)', '<number(1-65535):port>': 'TACACS+ port number' }, no: { syntax: 'port' },
      run: function (ctx) { server(ctx, 'tacacs').port = ctx.negated ? null : Number(ctx.args.port); changed(ctx); } },

    { id: 'radius.address', modes: R_MODE, syntax: 'address ipv4 <ipv4:ip> [auth-port <number(0-65535):auth>] [acct-port <number(0-65535):acct>]',
      help: Object.assign({ 'auth-port': 'UDP port for RADIUS authentication server (default is 1645)', '<number(0-65535):auth>': 'Authentication port number', 'acct-port': 'UDP port for RADIUS accounting server (default is 1646)', '<number(0-65535):acct>': 'Accounting port number' }, H_ADDR),
      no: { syntax: 'address' },
      run: function (ctx) {
        var s = server(ctx, 'radius');
        if (ctx.negated) { s.address = null; s.authPort = 1645; s.acctPort = 1646; changed(ctx); return; }
        s.address = ctx.args.ip;
        s.authPort = ctx.args.auth === undefined ? 1645 : Number(ctx.args.auth);
        s.acctPort = ctx.args.acct === undefined ? 1646 : Number(ctx.args.acct);
        changed(ctx);
      } },
    { id: 'radius.key', modes: R_MODE, syntax: 'key <line:key>', help: { key: H_KEY.key, '<line:key>': H_KEY['<line:value>'] }, no: { syntax: 'key' },
      run: function (ctx) { server(ctx, 'radius').key = ctx.negated ? null : parseKey(ctx.args.key); changed(ctx); } },
    { id: 'radius.timeout', modes: R_MODE, syntax: 'timeout <number(1-1000):seconds>', help: { timeout: 'Time to wait for this RADIUS server to reply (overrides default)', '<number(1-1000):seconds>': 'Wait time (default 5 seconds)' }, no: { syntax: 'timeout' },
      run: function (ctx) { server(ctx, 'radius').timeout = ctx.negated ? null : Number(ctx.args.seconds); changed(ctx); } }
  ];
});