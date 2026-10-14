// src/commands/exec/write.js — "write" / "write memory" / "write terminal": save or display the
// running configuration (IOS-BEHAVIOR §12.2). "write erase" lives in commands/exec/erase.js next
// to "erase startup-config", since both erase NVRAM identically. [P1-13]
CT.define('commands/exec/write', [], function () {
  'use strict';

  function save(ctx) {
    ctx.lab.saveStartup();
    ctx.out.lines(['Building configuration...', '[OK]']);
  }

  return [
    { id: 'exec.write', modes: ['priv-exec'], syntax: 'write', help: { write: 'Write running configuration to memory, network, or terminal' }, run: save },
    { id: 'exec.write.memory', modes: ['priv-exec'], syntax: 'write memory', help: { memory: 'Write to NV memory' }, run: save },
    { id: 'exec.write.terminal', modes: ['priv-exec'], syntax: 'write terminal', help: { terminal: 'Write to terminal' }, pipe: true, run: function (ctx) { ctx.out.lines(ctx.lab.renderRunning()); } }
  ];
});
