// src/commands/exec/reload.js — "reload": save prompt, confirm, boot text, fresh tree + startup
// replay, then "Press RETURN to get started!" (ARCHITECTURE §4.5, IOS-BEHAVIOR §12.4). [P1-13]
CT.define('commands/exec/reload', [], function () {
  'use strict';

  function isConfirmYes(answer) { return answer === '' || /^y(es)?$/i.test(answer); }
  function isYes(answer) { return /^y(es)?$/i.test(answer); }

  return {
    id: 'exec.reload',
    modes: ['priv-exec'],
    syntax: 'reload',
    help: { reload: 'Halt and perform a cold restart' },
    run: function* (ctx) {
      if (ctx.device.startupText != null && ctx.lab.isModified()) {
        ctx.out.print('');
        var save = yield ctx.ask({ kind: 'line', prompt: 'System configuration has been modified. Save? [yes/no]:', default: 'yes' });
        if (isYes(save)) {
          ctx.lab.saveStartup();
          ctx.out.lines(['Building configuration...', '[OK]']);
        }
      }

      var proceed = yield ctx.ask({ kind: 'confirm', prompt: 'Proceed with reload? [confirm]' });
      if (!isConfirmYes(proceed)) return;

      ctx.lab.reload();
      ctx.out.lines(ctx.profile.bootText);

      if (ctx.device.startupText != null) {
        ctx.out.print('Press RETURN to get started!');
        ctx.session.awaitReturnAfterBoot();
        return;
      }

      ctx.out.lines(['         --- System Configuration Dialog ---', '']);
      var dialog = yield ctx.ask({ kind: 'line', prompt: 'Would you like to enter the initial configuration dialog? [yes/no]: ', default: 'no' });
      if (isYes(dialog)) ctx.out.print('% Trainer: the initial configuration dialog is not implemented yet.');
      ctx.out.lines(['', '', 'Press RETURN to get started!']);
      ctx.session.awaitReturnAfterBoot();
    }
  };
});
