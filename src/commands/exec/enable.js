// src/commands/exec/enable.js — "enable": switch to privileged EXEC, prompting for a secret/password
// when one is configured (secret takes precedence over password, IOS-BEHAVIOR §12.1). [P1-08, P1-11]
CT.define('commands/exec/enable', ['util/hash', 'model/aaa'], function (hash, aaaModel) {
  'use strict';

  function checkEnable(enable, answer) {
    if (enable.secret) return hash.verifyMd5Crypt(answer, enable.secret);
    var expected = enable.passwordEncrypted ? hash.type7Decode(enable.password) : enable.password;
    return answer === expected;
  }

  return {
    id: 'exec.enable',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'enable',
    help: { enable: 'Turn on privileged commands' },
    run: function* (ctx) {
      if (ctx.mode === 'priv-exec') return; // already privileged: IOS accepts the command and does nothing
      var enable = ctx.config.enable;
      var methods = aaaModel.enableMethods(ctx.config);
      if (methods) {
        // aaa authentication enable: a server group is never reachable (skipped); enable checks the enable secret/password; none lets anyone in.
        for (var m = 0; m < methods.length; m++) {
          if (methods[m] === 'none') { ctx.enterMode('priv-exec'); return; }
          if (methods[m] !== 'enable' && methods[m] !== 'line') continue;
          if (!enable.secret && !enable.password) continue;
          for (var tries = 0; tries < 3; tries++) {
            var typed = yield ctx.ask({ kind: 'password', prompt: 'Password: ' });
            if (checkEnable(enable, typed)) { ctx.enterMode('priv-exec'); return; }
          }
          ctx.out.lines(['% Bad secrets', '']);
          return;
        }
        ctx.out.lines(['% Error in authentication.', '']);
        return;
      }
      if (!enable.secret && !enable.password) { ctx.enterMode('priv-exec'); return; }

      for (var attempt = 0; attempt < 3; attempt++) {
        var answer = yield ctx.ask({ kind: 'password', prompt: 'Password: ' });
        if (checkEnable(enable, answer)) { ctx.enterMode('priv-exec'); return; }
      }
      ctx.out.lines(['% Bad secrets', '']);
    }
  };
});
