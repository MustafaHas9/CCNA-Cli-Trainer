// src/commands/exec/disable.js — "disable": drop back to user EXEC. [P1-08]
CT.define('commands/exec/disable', [], function () {
  'use strict';
  return {
    id: 'exec.disable',
    modes: ['priv-exec'],
    syntax: 'disable',
    help: { disable: 'Turn off privileged commands' },
    run: function (ctx) {
      ctx.enterMode('user-exec');
    }
  };
});
