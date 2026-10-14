// src/commands/exec/enable.js — "enable": switch to privileged EXEC, prompting for a secret/password
// when one is configured (secret takes precedence over password, IOS-BEHAVIOR §12.1). [P1-08, P1-11]
CT.define('commands/exec/enable', ['util/hash'], function (hash) {
  'use strict';

  function checkEnable(enable, answer) {
    if (enable.secret) return hash.verifyMd5Crypt(answer, enable.secret);
    var expected = enable.passwordEncrypted ? hash.type7Decode(enable.password) : enable.password;
    return answer === expected;
  }

  return {
    id: 'exec.enable',
    modes: ['user-exec'],
    syntax: 'enable',
    help: { enable: 'Turn on privileged commands' },
    run: function* (ctx) {
      var enable = ctx.config.enable;
      if (!enable.secret && !enable.password) { ctx.enterMode('priv-exec'); return; }

      for (var attempt = 0; attempt < 3; attempt++) {
        var answer = yield ctx.ask({ kind: 'password', prompt: 'Password: ' });
        if (checkEnable(enable, answer)) { ctx.enterMode('priv-exec'); return; }
      }
      ctx.out.lines(['% Bad secrets', '']);
    }
  };
});
