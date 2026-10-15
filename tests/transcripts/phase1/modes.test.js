// tests/transcripts/phase1/modes.test.js — Phase 1 mode-transition transcripts (P1-08). [P1-08]
CT.define('tests/transcripts/phase1/modes.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-modes',
    env: 'any',
    cases: [
      { name: 'enable / configure terminal / exit / disable walks the full mode stack', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconfigure terminal\nexit\ndisable\n',
          expect: `
Router>enable
Router#configure terminal
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#exit
Router#
%SYS-5-CONFIG_I: Configured from console by console

Router#disable
Router>`
        });
      } },

      { name: 'Ctrl-Z from config mode echoes ^Z and leaves config with the SYS-5-CONFIG_I notice', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'en\nconf t\n{CTRL-Z}',
          expect: `
Router>en
Router#conf t
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#^Z
Router#
%SYS-5-CONFIG_I: Configured from console by console

Router#`
        });
      } },

      { name: '"e" alone is ambiguous between enable/exit at user EXEC', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'e\n',
          expect: `
Router>e
% Ambiguous command: "e"
Router>`
        });
      } },

      { name: '"enable foo" is invalid at the column where "foo" starts', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable foo\n',
          expect: `
Router>enable foo
              ^
% Invalid input detected at '^' marker.

Router>`
        });
      } },

      { name: '"configure terminal" is not valid at user EXEC', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'configure terminal\n',
          expect: `
Router>configure terminal
       ^
% Invalid input detected at '^' marker.

Router>`
        });
      } },

      { name: 'a single unrecognized word tries to translate it as a hostname', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'foo\n',
          expect: `
Router>foo
Translating "foo"...domain server (255.255.255.255)
% Unknown command or computer name, or unable to find computer address
Router>`
        });
      } },

      { name: 'Up-arrow recalls the previous history entry into the editable buffer', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\n{UP}',
          expect: `
Router>enable
Router#enable`
        });
      } },

      { name: 'one history buffer is shared by EXEC and config modes, like a real session', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow clock\nconf t\n{UP}{UP}{UP}',
          match: 'tail',
          expect: `
Router(config)#enable`
        });
      } },

      { name: 'logging out waits for RETURN: no prompt is printed until Enter is pressed', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nexit\n',
          match: 'tail',
          expect: `
Press RETURN to get started.
`
        });
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nexit\n\n',
          match: 'tail',
          expect: `
Press RETURN to get started.
Router>`
        });
      } },

      { name: '"end" from config mode leaves config with the SYS-5-CONFIG_I notice', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nend\n',
          expect: `
Router>enable
Router#conf t
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#end
Router#
%SYS-5-CONFIG_I: Configured from console by console

Router#`
        });
      } },

      { name: 'bare "configure" asks terminal/memory/network, defaults to terminal', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconfigure\n\n',
          expect: `
Router>enable
Router#configure
Configuring from terminal, memory, or network [terminal]?
Enter configuration commands, one per line.  End with CNTL/Z.
Router(config)#`
        });
      } }
    ]
  };
});
