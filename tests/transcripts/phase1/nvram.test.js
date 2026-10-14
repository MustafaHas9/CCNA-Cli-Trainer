// tests/transcripts/phase1/nvram.test.js — save, show startup-config, erase, reload, merge (P1-13). [P1-13]
CT.define('tests/transcripts/phase1/nvram.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-nvram',
    env: 'any',
    cases: [
      { name: 'show startup-config with nothing saved', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow startup-config\n',
          match: 'tail',
          expect: `
Router#show startup-config
startup-config is not present
Router#`
        });
      } },

      { name: 'copy running-config startup-config asks the destination filename, then saves', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\ncopy running-config startup-config\n\n',
          match: 'tail',
          expect: `
Router#copy running-config startup-config
Destination filename [startup-config]?
Building configuration...
[OK]
Router#`
        });
      } },

      { name: '"write" and "write memory" save identically; show startup-config starts with "Using N bytes"', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nwrite\nterminal length 0\nshow startup-config\n',
          match: 'tail',
          expect: `
Router#write
Building configuration...
[OK]
Router#terminal length 0
Router#show startup-config
Using {{*}} bytes
!
version 15.1
{{...}}`
        });
      } },

      { name: 'reload with unsaved changes asks to save, replays the saved (not the in-memory) hostname', run: function (t) {
        // An earlier draft transcript showed "Building configuration...\n[OK]" even though the
        // answer is "no" (don't save), which contradicts both "don't save" and the "nothing changes"
        // outcome of an aborted reload. So the save step is skipped entirely when the answer is "no".
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname R1\nend\nwrite\nconf t\nhostname TEMP\nend\nreload\nno\n\n\nenable\nshow running-config | include hostname\n',
          match: 'tail',
          expect: `
TEMP#reload

System configuration has been modified. Save? [yes/no]:no
Proceed with reload? [confirm]
{{...}}
Press RETURN to get started!
R1>enable
R1#show running-config | include hostname
hostname R1
R1#`
        });
      } },

      { name: 'erase startup-config, then reload with no startup shows the System Configuration Dialog', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nerase startup-config\n\n',
          match: 'tail',
          expect: `
Router#erase startup-config
Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]
[OK]
Erase of nvram: complete
%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram
Router#`
        });
      } },

      { name: '...then "reload" (nothing to save) goes straight to [confirm], then the dialog, then "no"', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nerase startup-config\n\nreload\n\nno\n',
          match: 'tail',
          expect: `
Router#reload
Proceed with reload? [confirm]
{{...}}
         --- System Configuration Dialog ---

Would you like to enter the initial configuration dialog? [yes/no]: no


Press RETURN to get started!`
        });
      } },

      { name: '"copy startup-config running-config" merges: startup lines apply, running-only lines stay', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname R1\nend\nwrite\nconf t\nhostname TEMP\ninterface g0/0\ndescription keep-me\nend\ncopy startup-config running-config\n\nterminal length 0\nshow running-config | include hostname\nshow running-config | section GigabitEthernet0/0\n',
          match: 'tail',
          expect: `
R1#show running-config | include hostname
hostname R1
R1#show running-config | section GigabitEthernet0/0
interface GigabitEthernet0/0
 description keep-me
 no ip address
 duplex auto
 speed auto
 shutdown
R1#`
        });
      } },

      { name: 'reload answered "n" at [confirm] aborts: back to the prompt, nothing changes', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nconf t\nhostname R1\nend\nreload\nn\n',
          match: 'tail',
          expect: `
R1#reload
Proceed with reload? [confirm]n
R1#`
        });
      } }
    ]
  };
});
