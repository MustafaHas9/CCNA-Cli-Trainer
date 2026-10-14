// src/commands/exec/copy.js — "copy running-config startup-config" (save) and
// "copy startup-config running-config" (merge onto the running tree). [P1-13]
CT.define('commands/exec/copy', [], function () {
  'use strict';

  return [
    {
      id: 'exec.copy.run-to-start',
      modes: ['priv-exec'],
      syntax: 'copy running-config startup-config',
      help: {
        copy: 'Copy from one file to another',
        'running-config': 'Copy from current system configuration',
        'startup-config': 'Copy to startup configuration'
      },
      run: function* (ctx) {
        yield ctx.ask({ kind: 'line', prompt: 'Destination filename [startup-config]? ', default: 'startup-config' });
        ctx.lab.saveStartup();
        ctx.out.lines(['Building configuration...', '[OK]']);
      }
    },
    {
      id: 'exec.copy.start-to-run',
      modes: ['priv-exec'],
      syntax: 'copy startup-config running-config',
      help: {
        'startup-config': 'Copy from startup configuration',
        'running-config': 'Update (merge with) current system configuration'
      },
      run: function* (ctx) {
        yield ctx.ask({ kind: 'line', prompt: 'Destination filename [running-config]? ', default: 'running-config' });
        ctx.lab.mergeStartupIntoRunning();
      }
    }
  ];
});
