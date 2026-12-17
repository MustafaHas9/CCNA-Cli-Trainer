// src/commands/line/transport.js — "transport input": which remote-access protocols a line accepts. [P4-12]
CT.define('commands/line/transport', [], function () {
  'use strict';
  var SYNTAX = 'transport input {all|none|ssh|telnet}:first [{ssh|telnet}:second]';
  return {
    id: 'line.transport.input',
    modes: ['config-line'],
    syntax: SYNTAX,
    help: {
      transport: 'Define transport protocols for line', input: 'Define which protocols to use when connecting to the terminal server',
      all: 'All protocols', none: 'No protocols', ssh: 'TCP/IP SSH protocol', telnet: 'TCP/IP Telnet protocol'
    },
    no: { syntax: 'transport input [{all|none|ssh|telnet}:first]' },
    render: {
      section: 'line',
      order: 50,
      lines: function (lineNode) { return lineNode.transport ? [' transport input ' + lineNode.transport.join(' ')] : []; }
    },
    examples: ['line vty 0 4\n transport input ssh', 'line vty 0 4\n transport input telnet ssh'],
    run: function (ctx) {
      var line = ctx.config.lines[ctx.modeContext.line];
      var a = ctx.args;
      if (ctx.negated || a.first === 'all') { line.transport = null; }
      else if (a.first === 'none') { line.transport = ['none']; }
      else {
        var set = [a.first];
        if (a.second && set.indexOf(a.second) === -1) set.push(a.second);
        line.transport = set.sort().reverse(); // IOS prints "telnet ssh"
      }
      ctx.configChanged('config');
    }
  };
});