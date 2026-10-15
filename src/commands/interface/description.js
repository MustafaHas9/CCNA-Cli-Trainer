// src/commands/interface/description.js — "description LINE": a free-text note for the interface. [P1-12]
CT.define('commands/interface/description', [], function () {
  'use strict';
  return {
    id: 'if.description',
    modes: ['config-if', 'config-if-range'],
    syntax: 'description <line:text>',
    help: { description: 'Interface specific description', '<line:text>': 'Up to 240 characters describing this interface' },
    no: { syntax: 'description [<line:text>]' },
    render: {
      section: 'interface',
      order: 10,
      lines: function (ifc) { return ifc.description ? [' description ' + ifc.description] : []; }
    },
    examples: ['interface GigabitEthernet0/0\n description ## to SW1 ##'],
    run: function (ctx) {
      var text = ctx.negated ? null : ctx.args.text.slice(0, 240);
      ctx.modeContext.interfaces.forEach(function (name) { ctx.config.interfaces[name].description = text; });
      ctx.configChanged('config');
    }
  };
});
