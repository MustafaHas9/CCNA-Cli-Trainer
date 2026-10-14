// src/engine/tokenizer.js — splits a typed line into tokens (with columns), a pipe tail, and comments. [P1-06]
CT.define('engine/tokenizer', [], function () {
  'use strict';

  var WORD_RE = /\S+/g;

  function tokenize(line) {
    var firstNonSpace = line.search(/\S/);
    if (firstNonSpace !== -1 && line.charAt(firstNonSpace) === '!') {
      return { tokens: [], pipe: null, comment: true };
    }

    var all = [];
    var m;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(line))) {
      all.push({ text: m[0], start: m.index });
    }

    var pipeIndex = -1;
    for (var i = 0; i < all.length; i++) {
      if (all[i].text === '|') { pipeIndex = i; break; }
    }

    if (pipeIndex === -1) {
      return { tokens: all, pipe: null, comment: false };
    }

    var commandTokens = all.slice(0, pipeIndex);
    var modifierTok = all[pipeIndex + 1] || null;
    var pipe = {
      modifier: modifierTok ? modifierTok.text : null,
      modifierStart: modifierTok ? modifierTok.start : null,
      pattern: '',
      pipeStart: all[pipeIndex].start
    };
    if (modifierTok) {
      var patternStart = modifierTok.start + modifierTok.text.length;
      pipe.pattern = line.slice(patternStart).replace(/^\s+/, '').replace(/\s+$/, '');
    }

    return { tokens: commandTokens, pipe: pipe, comment: false };
  }

  return { tokenize: tokenize };
});
