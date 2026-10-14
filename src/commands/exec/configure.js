// src/commands/exec/configure.js — "configure" / "configure terminal": enter global config mode. [P1-08]
// Bare "configure" asks where from (terminal/memory/network); only "terminal" is implemented,
// and any answer (or the default) proceeds as terminal, matching real IOS's [terminal] default.
CT.define('commands/exec/configure', [], function () {
  'use strict';
  return {
    id: 'exec.configure',
    modes: ['priv-exec'],
    syntax: 'configure [terminal]',
    help: { configure: 'Enter configuration mode', terminal: 'Configure from the terminal' },
    run: function* (ctx) {
      // "terminal" is a bare optional keyword (no arg name to bind), and may itself be
      // abbreviated ("conf t"), so detect it by token count rather than matching raw text.
      var tokenCount = ctx.raw.trim().split(/\s+/).filter(Boolean).length;
      if (tokenCount < 2) {
        yield ctx.ask({ kind: 'line', prompt: 'Configuring from terminal, memory, or network [terminal]? ', default: 'terminal' });
      }
      ctx.out.print('Enter configuration commands, one per line.  End with CNTL/Z.');
      ctx.enterMode('global-config');
    }
  };
});
