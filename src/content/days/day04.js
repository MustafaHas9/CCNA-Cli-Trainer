// src/content/days/day04.js — Day 4 pack: the CLI and basic device security (JITL Day 4). [P3-07]
CT.define('content/days/day04', [], function () {
  'use strict';

  // R1 + SW1; `r1` are R1's setup lines, `mode` where the R1 console opens.
  function lab(r1, mode) {
    return { preset: 'r1-sw1', devices: { R1: { config: r1 } }, start: { device: 'R1', mode: mode || 'user-exec' } };
  }

  var CONF = ['enable', 'configure terminal'];
  // For labs that already have an enable password, the console starts in privileged EXEC.
  var CONF_P = ['configure terminal'];

  var CHALLENGES = [
    // ---- configuration ----
    {
      id: 'd04-cfg-hostname', version: 1, type: 'config', day: 4, title: 'Name the router', difficulty: 1,
      tags: ['hostname', 'global-config'], blueprint: ['v1.1:5.1'],
      lab: lab([]),
      task: 'Change the router\'s name so the prompt reads Edge-R1.',
      hints: ['The name is set in global configuration mode.', 'hostname <name>'],
      checks: [{ rule: 'hostname.is', device: 'R1', value: 'Edge-R1' }],
      solution: { R1: CONF.concat(['hostname Edge-R1', 'end']) },
      explanation: 'The hostname command is entered in global configuration mode and changes the prompt immediately. ' +
        'It is a good first step on any new device because it shows which box you are logged in to.'
    },
    {
      id: 'd04-cfg-enable-secret', version: 1, type: 'config', day: 4, title: 'Protect privileged EXEC', difficulty: 1,
      tags: ['enable-secret', 'security'], blueprint: ['v1.1:5.1'],
      lab: lab([]),
      task: 'Require the password Cisco123 to enter privileged EXEC mode. Use the stronger command, not the plain-text one.',
      hints: ['There are two enable commands; one stores a hash.', 'enable secret <password>'],
      checks: [
        { rule: 'enable.secret', device: 'R1', set: true, password: 'Cisco123', label: 'An enable secret of Cisco123 is set' },
        { rule: 'enable.password', device: 'R1', set: false, label: 'No plain enable password is set' }
      ],
      solution: { R1: CONF.concat(['enable secret Cisco123', 'end']) },
      explanation: '"enable secret" stores a hashed password and always wins over "enable password". ' +
        'Use it instead of the older command, which keeps the password readable.'
    },
    {
      id: 'd04-cfg-enable-pw-encrypted', version: 1, type: 'config', day: 4, title: 'Enable password, stored encrypted', difficulty: 2,
      tags: ['enable-password', 'password-encryption', 'security'], blueprint: ['v1.1:5.1'],
      lab: lab([]),
      task: 'Set the enable password to Cisco123 and make sure it does not appear in plain text in the running-config.',
      hints: ['One command sets the password; another encrypts every plain-text password.', 'service password-encryption'],
      checks: [
        { rule: 'enable.password', device: 'R1', set: true, password: 'Cisco123', encrypted: true, label: 'The enable password is Cisco123 and stored encrypted' },
        { rule: 'service.passwordEncryption', device: 'R1', enabled: true }
      ],
      solution: { R1: CONF.concat(['enable password Cisco123', 'service password-encryption', 'end']) },
      explanation: '"service password-encryption" converts the plain-text passwords in the configuration to the weak type 7 form. ' +
        'It is easy to reverse, so it only stops someone reading a password over your shoulder.'
    },
    {
      id: 'd04-cfg-save', version: 1, type: 'config', day: 4, title: 'Save the configuration', difficulty: 1,
      tags: ['nvram', 'copy', 'startup-config'], blueprint: ['v1.1:5.1'],
      lab: lab(['hostname R1']),
      task: 'R1 has a configuration that exists only in RAM. Copy the running-config to the startup-config with the copy command.',
      hints: ['Both configs have long names; copy <source> <destination>.', 'Press Enter to accept the default filename.'],
      checks: [{ rule: 'startup.saved', device: 'R1', label: 'The startup-config matches the running-config' }],
      solution: { R1: ['enable', 'copy running-config startup-config', ''] },
      explanation: 'The running-config lives in RAM and is lost at reload. Copying it to the startup-config stores it in NVRAM, ' +
        'which the router reads at boot.'
    },
    {
      id: 'd04-cfg-remove-enable-pw', version: 1, type: 'config', day: 4, title: 'Remove a password', difficulty: 1,
      tags: ['enable-password', 'no-command'], blueprint: ['v1.1:5.1'],
      lab: lab(['enable password oldpass'], 'priv-exec'),
      task: 'R1 has an enable password of oldpass that nobody should use any more. Remove it.',
      hints: ['Put "no" in front of the command that created it.', 'no enable password'],
      checks: [{ rule: 'enable.password', device: 'R1', set: false, label: 'No enable password is set' }],
      solution: { R1: CONF_P.concat(['no enable password', 'end']) },
      explanation: 'Almost any configuration command is undone by repeating it with "no" in front. ' +
        'The password does not need to be typed again.'
    },
    {
      id: 'd04-cfg-console-pw', version: 1, type: 'config', day: 4, title: 'Lock the console', difficulty: 2,
      tags: ['line-console', 'login', 'security'], blueprint: ['v1.1:5.1'],
      lab: lab([]),
      task: 'Protect the console line: users must enter the password Cisco123 before they reach user EXEC.',
      hints: ['Enter the console line with "line console 0".', 'A password alone is not enough - the line must also check it.'],
      checks: [
        { rule: 'line.password', device: 'R1', line: 'con 0', set: true, password: 'Cisco123', label: 'The console password is Cisco123' },
        { rule: 'line.login', device: 'R1', line: 'con 0', value: true, label: 'The console asks for the password' }
      ],
      solution: { R1: CONF.concat(['line console 0', 'password Cisco123', 'login', 'end']) },
      explanation: 'Two commands work together: "password" stores the secret and "login" tells the line to ask for it. ' +
        'Without "login" the console lets everyone in.'
    },
    {
      id: 'd04-cfg-exec-timeout', version: 1, type: 'config', day: 4, title: 'Console idle timeout', difficulty: 2,
      tags: ['line-console', 'exec-timeout', 'logging-synchronous'], blueprint: ['v1.1:5.1'],
      lab: lab([]),
      task: 'On the console line, log users out after 5 minutes 30 seconds of inactivity, and stop log messages from interrupting typing.',
      hints: ['Both settings live under "line console 0".', 'exec-timeout <minutes> <seconds> and logging synchronous'],
      checks: [{ rule: 'line.option', device: 'R1', line: 'con 0', execTimeout: [5, 30], loggingSynchronous: true, label: 'Timeout 5:30 and logging synchronous are set' }],
      solution: { R1: CONF.concat(['line console 0', 'exec-timeout 5 30', 'logging synchronous', 'end']) },
      explanation: 'The default idle timeout is 10 minutes. "logging synchronous" redraws your partly typed command after a console message instead of leaving it mangled.'
    },

    // ---- troubleshooting ----
    {
      id: 'd04-trb-visible-pw', version: 1, type: 'troubleshoot', day: 4, title: 'A password anyone can read', difficulty: 2,
      tags: ['password-encryption', 'enable-password', 'show-running-config'], blueprint: ['v1.1:5.1'],
      lab: lab(['enable password cisco'], 'priv-exec'),
      task: 'A colleague noticed that "show running-config" displays the enable password as readable text. ' +
        'Hide it in the configuration without changing the password.',
      hints: ['Look for the line in "show running-config" that shows the password.', 'There is a single command that encrypts all plain-text passwords.'],
      checks: [{ rule: 'enable.password', device: 'R1', set: true, password: 'cisco', encrypted: true, label: 'The password is unchanged but no longer readable' }],
      solution: { R1: CONF_P.concat(['service password-encryption', 'end']) },
      explanation: 'The enable password was stored in clear text. "service password-encryption" converts it to a type 7 string; ' +
        'the password you type to log in does not change.'
    },
    {
      id: 'd04-trb-redundant-pw', version: 1, type: 'troubleshoot', day: 4, title: 'Two enable passwords', difficulty: 2,
      tags: ['enable-secret', 'enable-password'], blueprint: ['v1.1:5.1'],
      lab: lab(['enable password letmein', 'enable secret Str0ngSecret'], 'priv-exec'),
      task: 'R1 has both an enable password and an enable secret. Only one of them is ever used. ' +
        'Remove the one that is never used and keep the strong one.',
      hints: ['When both exist, IOS uses the one that stores a hash.', 'Remove the enable password.'],
      checks: [
        { rule: 'enable.password', device: 'R1', set: false, label: 'The unused enable password is gone' },
        { rule: 'enable.secret', device: 'R1', set: true, password: 'Str0ngSecret', label: 'The enable secret is kept' }
      ],
      solution: { R1: CONF_P.concat(['no enable password', 'end']) },
      explanation: 'The enable secret takes priority over the enable password, so the password is a weaker, ignored copy. ' +
        'Leaving it in the configuration only gives an attacker something to read.'
    },
    {
      id: 'd04-trb-console-no-login', version: 1, type: 'troubleshoot', day: 4, title: 'The console never asks for a password', difficulty: 2,
      tags: ['line-console', 'login', 'security'], blueprint: ['v1.1:5.1'],
      lab: lab(['line console 0', 'password Cisco123']),
      task: 'A password is configured on the console line, yet people reach user EXEC without being asked for it. ' +
        'Fix this without changing the password.',
      hints: ['Compare the console line in "show running-config" with a protected one.', 'The line must be told to check the password.'],
      checks: [
        { rule: 'line.login', device: 'R1', line: 'con 0', value: true, label: 'The console asks for the password' },
        { rule: 'line.password', device: 'R1', line: 'con 0', set: true, password: 'Cisco123', label: 'The password is unchanged' }
      ],
      solution: { R1: CONF.concat(['line console 0', 'login', 'end']) },
      explanation: 'A line only prompts for its password when "login" is configured. The password command alone stores the secret but never uses it.'
    },

    // ---- recall ----
    {
      id: 'd04-rec-save', version: 1, type: 'recall', day: 4, title: 'Save the config - any way you know', difficulty: 1,
      tags: ['nvram', 'recall'], blueprint: ['v1.1:5.1'],
      lab: lab(['hostname R1'], 'priv-exec'),
      task: 'Save the running configuration to NVRAM. Any of the commands that do this is accepted.',
      hints: ['There are at least three ways: a long copy command and two short write commands.'],
      checks: [{
        rule: 'any', label: 'R1 saved its configuration',
        checks: [
          { rule: 'command.executed', device: 'R1', command: 'copy running-config startup-config' },
          { rule: 'command.executed', device: 'R1', command: 'write memory' },
          { rule: 'command.executed', device: 'R1', command: 'write' }
        ]
      }],
      solution: { R1: ['write memory'] },
      explanation: '"copy running-config startup-config", "write memory" and plain "write" all do the same job. ' +
        'Typing any of them (abbreviated or not) counts.'
    },
    {
      id: 'd04-rec-show-startup', version: 1, type: 'recall', day: 4, title: 'Read the saved config', difficulty: 1,
      tags: ['show-commands', 'startup-config', 'recall'], blueprint: ['v1.1:5.1'],
      lab: lab(['hostname R1'], 'priv-exec'),
      task: 'Display the configuration that is stored in NVRAM and will be used at the next boot.',
      hints: ['It is a "show" command for the configuration in NVRAM.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show startup-config', label: 'R1 ran "show startup-config"' }],
      solution: { R1: ['show startup-config'] },
      explanation: '"show startup-config" prints the saved configuration. Compare it with "show running-config" to see changes that have not been saved yet.'
    },
    {
      id: 'd04-rec-show-running', version: 1, type: 'recall', day: 4, title: 'Read the active config', difficulty: 1,
      tags: ['show-commands', 'running-config', 'recall'], blueprint: ['v1.1:5.1'],
      lab: lab(['hostname R1'], 'priv-exec'),
      task: 'Display the configuration the router is running right now.',
      hints: ['It is a "show" command for the configuration in RAM.'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'show running-config', label: 'R1 ran "show running-config"' }],
      solution: { R1: ['show running-config'] },
      explanation: '"show running-config" prints the active configuration held in RAM. "sh run" is the usual shortcut.'
    },
    {
      id: 'd04-rec-encrypt-all', version: 1, type: 'recall', day: 4, title: 'Encrypt every plain-text password', difficulty: 1,
      tags: ['password-encryption', 'recall'], blueprint: ['v1.1:5.1'],
      lab: lab([], 'global-config'),
      task: 'You are in global configuration mode. Type the one command that encrypts all plain-text passwords in the configuration.',
      hints: ['It starts with "service".'],
      checks: [{ rule: 'command.executed', device: 'R1', command: 'service password-encryption', mode: 'global-config', label: 'R1 ran "service password-encryption"' }],
      solution: { R1: ['service password-encryption'] },
      explanation: '"service password-encryption" applies to every plain-text password already in the config and to any added later while it is on.'
    },
    {
      id: 'd04-rec-do-show', version: 1, type: 'recall', day: 4, title: 'A show command from config mode', difficulty: 2,
      tags: ['do-command', 'show-running-config', 'recall'], blueprint: ['v1.1:5.1'],
      lab: lab(['hostname R1'], 'global-config'),
      task: 'You are in global configuration mode. Display the running-config without leaving this mode.',
      hints: ['A short keyword lets you run privileged EXEC commands from any configuration mode.'],
      checks: [
        { rule: 'command.executed', device: 'R1', command: 'show running-config', label: 'R1 ran "show running-config"' },
        { rule: 'mode.is', device: 'R1', mode: 'global-config', label: 'The console is still in global configuration mode' }
      ],
      solution: { R1: ['do show running-config'] },
      explanation: '"do" in front of an EXEC command runs it from inside configuration mode, so you do not have to exit and re-enter.'
    }
  ];

  return { day: 4, title: 'The CLI and basic device security', challenges: CHALLENGES };
});
