// src/commands/exec/erase.js — "erase startup-config" / "write erase": clear NVRAM (IOS-BEHAVIOR §12.3). [P1-13]
CT.define('commands/exec/erase', [], function () {
  'use strict';

  function isConfirmYes(answer) { return answer === '' || /^y(es)?$/i.test(answer); }

  function* run(ctx) {
    var answer = yield ctx.ask({ kind: 'confirm', prompt: 'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]' });
    if (!isConfirmYes(answer)) return;
    ctx.lab.eraseStartup();
    ctx.out.lines(['[OK]', 'Erase of nvram: complete', '%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram']);
  }

  return [
    { id: 'exec.erase.startup-config', modes: ['priv-exec'], syntax: 'erase startup-config', help: { erase: 'Erase a filesystem', 'startup-config': 'Erase contents of configuration memory' }, run: run },
    { id: 'exec.write.erase', modes: ['priv-exec'], syntax: 'write erase', help: { erase: 'Erase NV memory' }, run: run }
  ];
});
