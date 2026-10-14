// src/commands/exec/exit.js — "exit" from user/privileged EXEC ends the console session. [P1-08]
CT.define('commands/exec/exit', [], function () {
  'use strict';
  return {
    id: 'exec.exit',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'exit',
    help: { exit: 'Exit from the EXEC' },
    run: function (ctx) {
      ctx.session.endSession();
    }
  };
});
