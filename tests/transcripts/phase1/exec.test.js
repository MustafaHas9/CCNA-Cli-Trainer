// tests/transcripts/phase1/exec.test.js — Phase 1 pager/pipe/help/stub-catalog transcripts (P1-09). [P1-09]
CT.define('tests/transcripts/phase1/exec.test', ['tests/lib/transcript'], function (transcript) {
  'use strict';

  return {
    suite: 'phase1-exec',
    env: 'any',
    cases: [
      { name: 'terminal length 5 pages "show version"; q stops and shows the prompt in place', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nterminal length 5\nshow version\nq',
          expect: `
Router>enable
Router#terminal length 5
Router#show version
Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.1(4)M4, RELEASE SOFTWARE (fc2)
Technical Support: http://www.cisco.com/techsupport
Copyright (c) 1986-2012 by Cisco Systems, Inc.
Compiled Thurs 5-Jan-12 15:41 by pt_team
Router#`
        });
      } },

      { name: 'terminal length 5 pages "show version"; before q the --More-- row is showing', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nterminal length 5\nshow version\n',
          match: 'tail',
          expect: `
Compiled Thurs 5-Jan-12 15:41 by pt_team
 --More-- `
        });
      } },

      { name: '"show version | include uptime" filters before paging', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow version | include uptime\n',
          expect: `
Router>enable
Router#show version | include uptime
Router uptime is 0 minutes
Router#`
        });
      } },

      { name: '"?" at user EXEC lists exactly the PT full-command block', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: '?',
          expect: `
Router>?
Exec commands:
  <1-99>      Session number to resume
  connect     Open a terminal connection
  disable     Turn off privileged commands
  disconnect  Disconnect an existing network connection
  enable      Turn on privileged commands
  exit        Exit from the EXEC
  logout      Exit from the EXEC
  ping        Send echo messages
  resume      Resume an active network connection
  show        Show running system information
  ssh         Open a secure shell client connection
  telnet      Open a telnet connection
  terminal    Set terminal line parameters
  traceroute  Trace route to destination

Router>`
        });
      } },

      { name: '"de?" lists the matching partial-word keywords on one line', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nde?',
          expect: `
Router>enable
Router#de?
debug  delete

Router#de`
        });
      } },

      { name: '"c" alone is ambiguous at privileged EXEC', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nc\n',
          expect: `
Router>enable
Router#c
% Ambiguous command: "c"
Router#`
        });
      } },

      { name: 'bare "terminal" is incomplete', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nterminal\n',
          expect: `
Router>enable
Router#terminal
% Incomplete command.

Router#`
        });
      } },

      { name: 'bare "show" gets its own "Type show ?" message', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow\n',
          expect: `
Router>enable
Router#show
% Type "show ?" for a list of subcommands

Router#`
        });
      } },

      { name: 'a stub keyword prints the not-implemented trainer message', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\ndir\n',
          expect: `
Router>enable
Router#dir
% Trainer: "dir" is not implemented yet.
Router#`
        });
      } },

      { name: '"show clock" reads the virtual boot clock', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow clock\n',
          expect: `
Router>enable
Router#show clock
*00:00:00.000 UTC Mon Mar 1 1993
Router#`
        });
      } },

      { name: '"show history" lists the EXEC history buffer', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow history\n',
          expect: `
Router>enable
Router#show history
  enable
  show history
Router#`
        });
      } },

      { name: '"?" at privileged EXEC pages at the default length-24, Space shows the rest', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\n?',
          expect: `
Router>enable
Router#?
Exec commands:
  <1-99>      Session number to resume
  auto        Exec level Automation
  clear       Reset functions
  clock       Manage the system clock
  configure   Enter configuration mode
  connect     Open a terminal connection
  copy        Copy from one file to another
  debug       Debugging functions (see also 'undebug')
  delete      Delete a file
  dir         List files on a filesystem
  disable     Turn off privileged commands
  disconnect  Disconnect an existing network connection
  enable      Turn on privileged commands
  erase       Erase a filesystem
  exit        Exit from the EXEC
  logout      Exit from the EXEC
  mkdir       Create new directory
  more        Display the contents of a file
  no          Disable debugging informations
  ping        Send echo messages
  reload      Halt and perform a cold restart
  resume      Resume an active network connection
 --More-- `
        });
      } },

      { name: '"?" at privileged EXEC: Space shows the remaining entries, then a blank line, then the prompt', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\n?{SPACE}',
          match: 'tail',
          expect: `
  resume      Resume an active network connection
  rmdir       Remove existing directory
  send        Send a message to other tty lines
  setup       Run the SETUP command facility
  show        Show running system information
  ssh         Open a secure shell client connection
  telnet      Open a telnet connection
  terminal    Set terminal line parameters
  traceroute  Trace route to destination
  undebug     Disable debugging functions (see also 'debug')
  vlan        Configure VLAN parameters
  write       Write running configuration to memory, network, or terminal

Router#`
        });
      } },

      { name: 'pipe with a bad regex prints an error and no output', run: function (t) {
        transcript.run(t, {
          preset: 'r1-only', device: 'R1',
          keys: 'enable\nshow version | include (\n',
          expect: `
Router>enable
Router#show version | include (
% Invalid regular expression
Router#`
        });
      } }
    ]
  };
});
