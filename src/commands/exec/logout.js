// src/commands/exec/logout.js — "logout" from user/privileged EXEC ends the console session. [P1-08]
CT.define('commands/exec/logout', [], function () {
  'use strict';
  return {
    id: 'exec.logout',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'logout',
    help: { logout: 'Exit from the EXEC' },
    run: function (ctx) {
      ctx.session.endSession();
    }
  };
});
