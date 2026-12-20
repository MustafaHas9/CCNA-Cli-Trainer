// src/commands/show/session-info.js - small status commands: show privilege/users/sessions/ssh, show ip dhcp conflict, terminal monitor. [P4-37]
CT.define('commands/show/session-info', [], function () {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var SHOW = { show: 'Show running system information' };
  function help(extra) { return Object.assign({}, SHOW, extra); }
  var ROUTER = { deviceKinds: ['router'] };

  return [
    { id: 'show.privilege', modes: MODES, syntax: 'show privilege', help: help({ privilege: 'Show current privilege level' }),
      run: function (ctx) { ctx.out.print('Current privilege level is ' + (ctx.mode === 'priv-exec' ? 15 : 1)); } },
    { id: 'show.users', modes: MODES, syntax: 'show users', pipe: true, help: help({ users: 'Display information about terminal lines' }),
      run: function (ctx) {
        ctx.out.lines(['    Line       User       Host(s)              Idle       Location', '*  0 con 0                idle                 00:00:00 ', '',
          '  Interface    User               Mode         Idle     Peer Address', '']);
      } },
    { id: 'show.sessions', modes: MODES, syntax: 'show sessions', help: help({ sessions: 'Information about Telnet connections' }),
      run: function (ctx) { ctx.out.print('% No connections open'); } },
    { id: 'show.ssh', modes: MODES, syntax: 'show ssh', pipe: true, help: help({ ssh: 'Status of SSH server connections' }),
      run: function (ctx) { ctx.out.lines(['%No SSHv2 server connections running.', '%No SSHv1 server connections running.']); } },
    { id: 'show.ip.dhcp.conflict', modes: MODES, altScope: { dhcp: ROUTER }, syntax: 'show ip dhcp conflict', pipe: true,
      help: help({ ip: 'IP information', dhcp: 'Show items in the DHCP database', conflict: 'Show all conflicting IP addresses' }),
      run: function (ctx) { ctx.out.lines(['IP address        Detection method   Detection time          VRF']); } },
    { id: 'exec.terminal.monitor', modes: MODES, syntax: 'terminal monitor', help: { terminal: 'Set terminal line parameters', monitor: 'Copy debug output to the current terminal line' },
      run: function () {} }
  ];
});