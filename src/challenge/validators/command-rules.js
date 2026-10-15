// src/challenge/validators/command-rules.js — "was this command run" and "which mode is the console in" (ARCH §8.3). [P3-02]
CT.define('challenge/validators/command-rules', [], function () {
  'use strict';

  return [
    {
      // Compares the resolved command, not the typed text: "sh ip int br", "do show ip interface brief" and
      // "show ip interface brief" are the same command; "show ip interface" is a different one.
      rule: 'command.executed',
      params: { device: 'role', command: 'string', 'minCount?': 'int', 'mode?': 'string' },
      describe: function (p) { return p.device + ' ran "' + p.command + '"'; },
      check: function (view, p) {
        var want = view.resolveCommand(p.command, p.device, p.mode);
        if (!want) return { pass: false, detail: 'the challenge names a command that does not exist' };
        var count = view.commandLog(p.device).filter(function (e) { return e.specId === want.specId && e.negated === want.negated; }).length;
        var needed = p.minCount || 1;
        return { pass: count >= needed, detail: count ? 'run ' + count + ' time(s)' : 'not run yet' };
      }
    },
    {
      rule: 'mode.is',
      params: { device: 'role', mode: 'string' },
      describe: function (p) { return p.device + ' console is in ' + p.mode; },
      check: function (view, p) {
        var mode = view.modeOf(p.device);
        return { pass: mode === p.mode, detail: 'console is in ' + mode };
      }
    }
  ];
});
