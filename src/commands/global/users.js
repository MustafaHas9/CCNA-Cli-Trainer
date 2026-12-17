// src/commands/global/users.js — "username", "ip domain-name", "ip ssh version": local accounts and SSH prerequisites. [P4-12]
CT.define('commands/global/users', ['util/hash'], function (hash) {
  'use strict';

  var USER_HELP = {
    username: 'Establish User Name Authentication',
    '<word:name>': 'User name',
    privilege: 'Set user privilege level',
    '<number(0-15):level>': 'User privilege level',
    secret: 'Specify the secret for the user',
    password: 'Specify the password for the user',
    '0': 'Specifies an UNENCRYPTED password will follow',
    '5': 'Specifies a MD5 ENCRYPTED secret will follow',
    '7': 'Specifies a HIDDEN password will follow',
    '<line:value>': 'The UNENCRYPTED (cleartext) user password'
  };
  var USER = 'username <word:name> [privilege <number(0-15):level>] {secret|password}:kind [{0|5|7}:form] <line:value>';

  function userLine(u) {
    var parts = ['username', u.name];
    if (u.privilege !== null && u.privilege !== 1) parts.push('privilege', u.privilege);
    parts.push(u.kind, u.enc, u.value);
    return parts.join(' ');
  }

  function runUser(ctx) {
    var users = ctx.config.users;
    if (ctx.negated) {
      var at = users.findIndex(function (u) { return u.name === ctx.args.name; });
      if (at === -1) { ctx.out.print('%Unable to find user ' + ctx.args.name); return; }
      users.splice(at, 1);
      ctx.configChanged('config');
      return;
    }
    var a = ctx.args;
    var form = a.form === undefined ? 0 : Number(a.form);
    var user = { name: a.name, privilege: a.level === undefined ? null : Number(a.level), kind: a.kind, enc: form, value: a.value };
    if (a.kind === 'secret') {
      if (form === 7) { ctx.out.print('% Invalid type specified'); return; }
      if (form !== 5) { user.value = hash.pseudoMd5Crypt(a.value); user.enc = 5; }
    } else {
      if (form === 5) { ctx.out.print('% Invalid type specified'); return; }
      if (form === 0 && ctx.config.service.passwordEncryption) { user.value = hash.type7Encode(a.value); user.enc = 7; }
    }
    var existing = users.findIndex(function (u) { return u.name === a.name; });
    if (existing === -1) users.push(user); else users[existing] = user;
    ctx.configChanged('config');
  }

  function domainSpec(id, syntax, withRender) {
    var spec = {
      id: id,
      modes: ['global-config'],
      syntax: syntax,
      help: { ip: 'Global IP configuration subcommands', domain: 'Domain configuration', 'domain-name': 'Define the default domain name', name: 'Define the default domain name', '<word:name>': 'Default domain name' },
      no: { syntax: syntax.replace(' <word:name>', ' [<word:name>]') },
      examples: [syntax.replace('<word:name>', 'lab.local')],
      run: function (ctx) {
        ctx.config.ip.domainName = ctx.negated ? null : ctx.args.name;
        ctx.configChanged('config');
      }
    };
    if (withRender) spec.render = { section: 'ip-global', order: 12, lines: function (tree) { return tree.ip.domainName ? ['ip domain-name ' + tree.ip.domainName] : []; } };
    else delete spec.examples;
    return spec;
  }

  return [
    {
      id: 'global.username', modes: ['global-config'], syntax: USER, help: USER_HELP, no: { syntax: 'username <word:name>' },
      render: { section: 'users', order: 10, lines: function (tree) { return tree.users.map(userLine); } },
      examples: ['username admin privilege 15 secret Cisco123', 'username bob password cisco'],
      run: runUser
    },
    domainSpec('global.ip.domain-name', 'ip domain-name <word:name>', true),
    domainSpec('global.ip.domain.name', 'ip domain name <word:name>', false),
    {
      id: 'global.ip.ssh.version', modes: ['global-config'], syntax: 'ip ssh version {1|2}:version',
      help: { ip: 'Global IP configuration subcommands', ssh: 'Configure ssh options', version: 'Set protocol version', '1': 'Protocol version 1', '2': 'Protocol version 2' },
      no: { syntax: 'ip ssh version' },
      render: { section: 'users', order: 90, lines: function (tree) { return tree.ip.sshVersion ? ['ip ssh version ' + tree.ip.sshVersion] : []; } },
      examples: ['ip ssh version 2'],
      run: function (ctx) { ctx.config.ip.sshVersion = ctx.negated ? null : Number(ctx.args.version); ctx.configChanged('config'); }
    }
  ];
});
