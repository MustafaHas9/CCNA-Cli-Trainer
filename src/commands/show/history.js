// src/commands/show/history.js — "show history": the current EXEC history buffer. [P1-09]
CT.define('commands/show/history', [], function () {
  'use strict';
  return {
    id: 'show.history',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show history',
    help: { history: 'Display the session command history' },
    run: function (ctx) {
      ctx.out.lines(ctx.session.historyFor('exec').map(function (line) { return '  ' + line; }));
    }
  };
});
