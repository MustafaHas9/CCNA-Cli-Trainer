// src/commands/stubs/exec.js — the complete PT EXEC-level keyword catalog not yet implemented. [P1-09]
// Real IOS keywords the trainer doesn't implement yet. They appear in "?", take part in abbreviation
// and ambiguity, and print "% Trainer: ... is not implemented yet." when run, swallowing any further
// tokens. When a later task implements one of these for real, the registry shadows this entry
// automatically (ARCHITECTURE §6.13, IOS-BEHAVIOR §6.6) — this file never needs editing for that.
CT.define('commands/stubs/exec', [], function () {
  'use strict';

  function stub(id, modes, keyword, helpText) {
    var h = { '<line:rest>': 'Not yet implemented' };
    h[keyword] = helpText;
    return { id: id, stub: true, modes: modes, syntax: keyword + ' [<line:rest>]', help: h };
  }

  var USER = ['user-exec', 'priv-exec'];
  var PRIV = ['priv-exec'];
  // The 2960 lacks these (IOS-BEHAVIOR §6.6).
  var ROUTER_ONLY = ['auto', 'mkdir', 'rmdir', 'send'];

  // User EXEC (both levels), IOS-BEHAVIOR §6.1 / §6.6.
  var userWords = [
    ['connect', 'Open a terminal connection'],
    ['disconnect', 'Disconnect an existing network connection'],
    ['ping', 'Send echo messages'],
    ['resume', 'Resume an active network connection'],
    ['ssh', 'Open a secure shell client connection'],
    ['telnet', 'Open a telnet connection'],
    ['traceroute', 'Trace route to destination']
  ];

  // Privileged EXEC additions, IOS-BEHAVIOR §6.1 / §6.6.
  var privWords = [
    ['auto', 'Exec level Automation'],
    ['clear', 'Reset functions'],
    ['clock', 'Manage the system clock'],
    ['copy', 'Copy from one file to another'],
    ['debug', "Debugging functions (see also 'undebug')"],
    ['delete', 'Delete a file'],
    ['dir', 'List files on a filesystem'],
    ['erase', 'Erase a filesystem'],
    ['mkdir', 'Create new directory'],
    ['more', 'Display the contents of a file'],
    ['no', 'Disable debugging informations'],
    ['reload', 'Halt and perform a cold restart'],
    ['rmdir', 'Remove existing directory'],
    ['send', 'Send a message to other tty lines'],
    ['setup', 'Run the SETUP command facility'],
    ['undebug', "Disable debugging functions (see also 'debug')"],
    ['vlan', 'Configure VLAN parameters'],
    ['write', 'Write running configuration to memory, network, or terminal']
  ];

  var specs = userWords.map(function (w) { return stub('stub.exec.' + w[0], USER, w[0], w[1]); })
    .concat(privWords.map(function (w) {
      var spec = stub('stub.exec.' + w[0], PRIV, w[0], w[1]);
      if (ROUTER_ONLY.indexOf(w[0]) !== -1) spec.scope = { deviceKinds: ['router'] };
      return spec;
    }));

  // "disable" is real, but only registered for priv-exec (commands/exec/disable.js); PT's user-exec
  // "?" lists it too (IOS-BEHAVIOR §6.1), so give that one node a help-only entry (no accept — typing
  // "disable" at user EXEC, already unprivileged, is not a tested path).
  specs.push({ id: 'stub.exec.disable-help', helpOnly: true, modes: ['user-exec'], help: { disable: 'Turn off privileged commands' } });

  // Likewise "enable" is only registered for user-exec (commands/exec/enable.js); PT's priv-exec
  // "?" lists it too (it still prompts for a secret/password to raise the privilege level further
  // in real IOS), so give it a help-only entry there as well.
  specs.push({ id: 'stub.exec.enable-help', helpOnly: true, modes: ['priv-exec'], help: { enable: 'Turn on privileged commands' } });

  // "<1-99>": a bare session number resumes a suspended connection.
  specs.push({
    id: 'stub.exec.session-number',
    stub: true,
    modes: USER,
    syntax: '<number(1-99):session>',
    help: { '<number(1-99):session>': 'Session number to resume' }
  });

  return specs;
});
