// src/commands/global/aaa.js — "aaa new-model" and the authentication, authorization and accounting method lists. [P4-21]
CT.define('commands/global/aaa', ['model/aaa'], function (aaaModel) {
  'use strict';

  var MODES = ['global-config'];
  var ROUTER_SWITCH = { deviceKinds: ['router', 'switch'] };
  var BASE = { aaa: 'Authentication, Authorization and Accounting.', '<word:list>': 'Named method list (use "default" for the default list)', '<line:methods>': 'Methods: local, enable, line, none, group tacacs+, group radius, group <name>' };
  var HELP_METHODS = { '<line:methods>': BASE['<line:methods>'] };

  function help(extra) { return Object.assign({}, BASE, extra); }
  function invalid(ctx) { ctx.out.print("% Invalid input detected at '^' marker."); }
  function ready(ctx) { if (ctx.config.aaa.newModel) return true; invalid(ctx); return false; }

  function lines(tree) {
    if (!tree.aaa.newModel) return [];
    return ['aaa new-model'].concat(aaaModel.listLines(tree.aaa), ['aaa session-id common']);
  }

  // One spec per list kind; "entry" turns the arguments into a list record.
  function listSpec(id, syntax, noSyntax, extraHelp, example, entry) {
    return {
      id: id, modes: MODES, scope: ROUTER_SWITCH, syntax: syntax, help: help(Object.assign({}, HELP_METHODS, extraHelp)),
      no: { syntax: noSyntax }, examples: [example],
      run: function (ctx) {
        if (!ready(ctx)) return;
        var base = entry(ctx.args);
        if (ctx.negated) {
          if (!aaaModel.removeList(ctx.config.aaa, base.kind, base.type, base.name, base.level)) ctx.out.print('% AAA method list not found');
          ctx.configChanged('config');
          return;
        }
        var parsed = aaaModel.parseMethods(ctx.args.methods);
        if (parsed.error) { if (parsed.error === 'incomplete') ctx.out.print('% Incomplete command.'); else invalid(ctx); return; }
        base.methods = parsed.methods;
        aaaModel.setList(ctx.config.aaa, base);
        ctx.configChanged('config');
      }
    };
  }

  var AUTHN = { authentication: 'Authentication configurations parameters.', login: 'Set authentication lists for logins.', enable: 'Set authentication list for enable.' };
  var AUTHZ = { authorization: 'Authorization configurations parameters.', exec: 'For starting an exec (shell).', network: 'For network services. (PPP, SLIP, ARAP)', commands: 'For exec (shell) commands.', '<number(0-15):level>': 'Enable level' };
  var ACCT = { accounting: 'Accounting configurations parameters.', exec: 'For exec (shell) accounting.', network: 'For network services. (PPP, SLIP, ARAP)', connection: 'For outbound connections. (telnet, rlogin)', system: 'For system events.', commands: 'For exec (shell) commands.',
    '<number(0-15):level>': 'Enable level', 'start-stop': 'Record start and stop without waiting', 'stop-only': 'Record stop when service terminates', none: 'No accounting', 'wait-start': 'Same as start-stop but wait for the start record' };

  return [
    {
      id: 'global.aaa.new-model', modes: MODES, scope: ROUTER_SWITCH, syntax: 'aaa new-model',
      help: help({ 'new-model': 'Enable NEW access control commands and functions.(Disables OLD commands.)' }),
      no: { syntax: 'aaa new-model' },
      render: { section: 'users', order: 1, lines: lines },
      examples: ['aaa new-model', 'aaa new-model\naaa authentication login default group tacacs+ local\naaa authentication login CONSOLE none\naaa authentication enable default enable\naaa authorization exec default local\naaa authorization commands 15 default local\naaa accounting exec default start-stop group radius'],
      run: function (ctx) {
        ctx.config.aaa.newModel = !ctx.negated;
        if (ctx.negated) ctx.config.aaa.lists = [];
        ctx.configChanged('config');
      }
    },
    {
      id: 'global.aaa.session-id', modes: MODES, scope: ROUTER_SWITCH, syntax: 'aaa session-id {common|unique}:mode',
      help: help({ 'session-id': 'AAA Session ID', common: 'Ensure session ids are the same for all AAA Accounting records', unique: 'Ensure session ids are unique for each AAA Accounting record' }),
      run: function (ctx) { if (!ready(ctx)) return; }
    },
    listSpec('global.aaa.authentication.login', 'aaa authentication login <word:list> <line:methods>', 'aaa authentication login <word:list>', AUTHN,
      'aaa new-model\naaa authentication login VTY local', function (a) { return { kind: 'authentication', type: 'login', name: a.list }; }),
    listSpec('global.aaa.authentication.enable', 'aaa authentication enable default <line:methods>', 'aaa authentication enable default', Object.assign({ default: 'The default authentication list.' }, AUTHN),
      'aaa new-model\naaa authentication enable default enable', function () { return { kind: 'authentication', type: 'enable', name: 'default' }; }),
    listSpec('global.aaa.authorization.type', 'aaa authorization {exec|network}:type <word:list> <line:methods>', 'aaa authorization {exec|network}:type <word:list>', AUTHZ,
      'aaa new-model\naaa authorization network default local', function (a) { return { kind: 'authorization', type: a.type, name: a.list }; }),
    listSpec('global.aaa.authorization.commands', 'aaa authorization commands <number(0-15):level> <word:list> <line:methods>', 'aaa authorization commands <number(0-15):level> <word:list>', AUTHZ,
      'aaa new-model\naaa authorization commands 1 default local', function (a) { return { kind: 'authorization', type: 'commands', level: a.level, name: a.list }; }),
    {
      id: 'global.aaa.accounting', modes: MODES, scope: ROUTER_SWITCH,
      syntax: 'aaa accounting {exec|network|connection|system}:type <word:list> {start-stop|stop-only|none|wait-start}:record [<line:methods>]',
      help: help(Object.assign({}, HELP_METHODS, ACCT)), no: { syntax: 'aaa accounting {exec|network|connection|system}:type <word:list>' },
      examples: ['aaa new-model\naaa accounting connection default start-stop group tacacs+'],
      run: function (ctx) { accounting(ctx, ctx.args.type, undefined); }
    },
    {
      id: 'global.aaa.accounting.commands', modes: MODES, scope: ROUTER_SWITCH,
      syntax: 'aaa accounting commands <number(0-15):level> <word:list> {start-stop|stop-only|none|wait-start}:record [<line:methods>]',
      help: help(Object.assign({}, HELP_METHODS, ACCT)), no: { syntax: 'aaa accounting commands <number(0-15):level> <word:list>' },
      examples: ['aaa new-model\naaa accounting commands 15 default stop-only group tacacs+'],
      run: function (ctx) { accounting(ctx, 'commands', ctx.args.level); }
    }
  ];

  function accounting(ctx, type, level) {
    if (!ready(ctx)) return;
    var a = ctx.args;
    if (ctx.negated) {
      if (!aaaModel.removeList(ctx.config.aaa, 'accounting', type, a.list, level)) ctx.out.print('% AAA method list not found');
      ctx.configChanged('config');
      return;
    }
    var methods = [];
    if (a.record !== 'none' || a.methods !== undefined) {
      if (a.methods === undefined) { ctx.out.print('% Incomplete command.'); return; }
      var parsed = aaaModel.parseMethods(a.methods);
      if (parsed.error) { if (parsed.error === 'incomplete') ctx.out.print('% Incomplete command.'); else invalid(ctx); return; }
      methods = parsed.methods;
    }
    aaaModel.setList(ctx.config.aaa, { kind: 'accounting', type: type, level: level, name: a.list, record: a.record, methods: methods });
    ctx.configChanged('config');
  }
});