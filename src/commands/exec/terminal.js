// src/commands/exec/terminal.js — "terminal length" / "terminal history size": per-session display settings. [P1-09]
CT.define('commands/exec/terminal', [], function () {
  'use strict';

  return [
    {
      id: 'exec.terminal.length',
      modes: ['user-exec', 'priv-exec'],
      syntax: 'terminal length <number(0-512):n>',
      help: {
        terminal: 'Set terminal line parameters',
        length: 'Set number of lines on a screen',
        '<number(0-512):n>': 'Number of lines on screen (0 for no pausing)'
      },
      run: function (ctx) { ctx.session.setSetting('length', ctx.args.n); }
    },
    {
      id: 'exec.terminal.history.size',
      modes: ['user-exec', 'priv-exec'],
      syntax: 'terminal history size <number(0-256):n>',
      help: {
        history: 'Enable and control the command history function',
        size: 'Set history buffer size',
        '<number(0-256):n>': 'Size of history buffer'
      },
      run: function (ctx) { ctx.session.setHistorySize(ctx.args.n); }
    }
  ];
});
