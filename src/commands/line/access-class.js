// src/commands/line/access-class.js — "access-class {name | number} in": limit who may reach the line. [P4-09]
CT.define('commands/line/access-class', [], function () {
  'use strict';

  return {
    id: 'line.access-class',
    modes: ['config-line'],
    syntax: 'access-class <word:name> {in|out}:dir',
    help: { 'access-class': 'Filter connections based on an IP access list', '<word:name>': 'IP access list', in: 'Filter incoming connections', out: 'Filter outgoing connections' },
    no: { syntax: 'access-class [<word:name> {in|out}:dir]' },
    render: {
      section: 'line',
      order: 5,
      lines: function (lineNode) {
        var c = lineNode.accessClass;
        if (!c) return [];
        var out = [];
        if (c.in) out.push(' access-class ' + c.in + ' in');
        if (c.out) out.push(' access-class ' + c.out + ' out');
        return out;
      }
    },
    examples: ['line vty 0 4\n access-class 10 in'],
    run: function (ctx) {
      var line = ctx.config.lines[ctx.modeContext.line];
      if (!line.accessClass) line.accessClass = { in: null, out: null };
      if (ctx.negated) {
        if (ctx.args.dir) line.accessClass[ctx.args.dir] = null; else { line.accessClass.in = null; line.accessClass.out = null; }
      } else {
        line.accessClass[ctx.args.dir] = ctx.args.name;
      }
      ctx.configChanged('config');
    }
  };
});
