// tests/transcripts/phase1/security.test.js — enable secret/password, line passwords, console
// login, exec-timeout and ip domain-lookup transcripts (P1-11). [P1-11]
CT.define('tests/transcripts/phase1/security.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-security',
    env: 'any',
    cases: [
      { name: 'enable secret prompts for a password, correct answer enters priv-exec', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nenable secret Cisco123\nend\n\ndisable\nenable\nCisco123\n',
          match: 'tail',
          expect: `
Router>enable
Password:
Router#`
        });
      } },

      { name: 'three wrong secrets print "% Bad secrets" and stay at user EXEC', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nenable secret Cisco123\nend\n\ndisable\nenable\na\nb\nc\n',
          match: 'tail',
          expect: `
Router>enable
Password:
Password:
Password:
% Bad secrets

Router>`
        });
      } },

      { name: 'service password-encryption converts an existing enable password to type 7', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nenable password cisco\nservice password-encryption\ndo show running-config | include enable\n',
          match: 'tail',
          expect: `
Router(config)#do show running-config | include enable
enable password 7 00071A150754
Router(config)#`
        });
      } },

      { name: 'enable secret always renders as a type-5 hash', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nenable secret Cisco123\ndo show running-config | include secret\n',
          match: 'tail',
          expect: `
Router(config)#do show running-config | include secret
enable secret 5 $1\${{*}}
Router(config)#`
        });
      } },

      { name: 'line console 0 login+password gates the post-logout prompt', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nline console 0\npassword cisco\nlogin\nend\n\nexit\n\ncisco\n',
          match: 'tail',
          expect: `
Press RETURN to get started.
Router>
User Access Verification

Password:
Router>`
        });
      } },

      { name: '"no ip domain-lookup" skips the DNS-translation text', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nno ip domain-lookup\nend\nfoo\n',
          match: 'tail',
          expect: `
Router#foo
Translating "foo"
% Unknown command or computer name, or unable to find computer address
Router#`
        });
      } },

      { name: 'exec-timeout drops the idle session after it elapses', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          settings: { honorExecTimeout: true },
          steps: [
            { device: 'R1', open: true, keys: 'enable\nconf t\nline console 0\nexec-timeout 0 1\nend\n' },
            { device: 'R1', advance: 1000,
              expect: `
Router#




Router con0 is now available






Press RETURN to get started.`,
              match: 'tail' }
          ]
        });
      } },

      { name: 'line vty 0 4 password and login render in order under their own block', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nterminal length 0\nconf t\nline vty 0 4\npassword x\nlogin\nend\nshow running-config | section vty\n',
          match: 'tail',
          expect: `
Router#show running-config | section vty
line vty 0 4
 password x
 login
Router#`
        });
      } }
    ]
  };
});
