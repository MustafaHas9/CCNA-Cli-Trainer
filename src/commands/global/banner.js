// src/commands/global/banner.js — "banner motd|login|exec <delim>text<delim>": a one-line login banner. [P4-12]
CT.define('commands/global/banner', [], function () {
  'use strict';
  var SYNTAX = 'banner {motd|login|exec}:kind <line:text>';

  function parse(raw) {
    var s = raw.replace(/^\s+/, '');
    var d = s.charAt(0);
    if (!d) return null;
    var end = s.indexOf(d, 1);
    if (end === -1) return null;
    return s.slice(1, end);
  }

  return {
    id: 'global.banner',
    modes: ['global-config'],
    syntax: SYNTAX,
    help: {
      banner: 'Define a login banner', motd: 'Set Message of the Day banner', login: 'Set login banner', exec: 'Set EXEC process creation banner',
      '<line:text>': 'LINE c banner-text c, where \'c\' is a delimiting character'
    },
    no: { syntax: 'banner {motd|login|exec}:kind' },
    render: {
      section: 'banner',
      order: 10,
      lines: function (tree) {
        return ['motd', 'login', 'exec'].filter(function (k) { return tree.banner[k] !== null; })
          .map(function (k) { return 'banner ' + k + ' ^C' + tree.banner[k] + '^C'; });
      }
    },
    examples: ['banner motd #Authorized access only#'],
    run: function (ctx) {
      if (ctx.negated) { ctx.config.banner[ctx.args.kind] = null; ctx.configChanged('config'); return; }
      var raw = ctx.args.text;
      var body = /^\s*\^C/.test(raw) ? parse(raw.replace(/^\s*\^C/, '^').replace(/\^C/g, '^')) : parse(raw);
      if (body === null) { ctx.out.print('% Trainer: put the whole banner on one line, between two copies of a delimiter character (for example: banner motd #Keep out#).'); return; }
      ctx.config.banner[ctx.args.kind] = body;
      ctx.configChanged('config');
    }
  };
});