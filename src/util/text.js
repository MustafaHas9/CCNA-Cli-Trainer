// src/util/text.js — padding, column layout and wrapping helpers for IOS-style table output. [P1-03]
CT.define('util/text', [], function () {
  'use strict';

  function padRight(str, width, ch) {
    ch = ch || ' ';
    str = String(str);
    if (str.length >= width) return str;
    return str + ch.repeat(width - str.length);
  }

  function padLeft(str, width, ch) {
    ch = ch || ' ';
    str = String(str);
    if (str.length >= width) return str;
    return ch.repeat(width - str.length) + str;
  }

  function trimRight(str) {
    return String(str).replace(/[ \t]+$/, '');
  }

  // columns(['a','b'], [3,3]) -> 'a  b  ' (each cell padded right to its own width, concatenated)
  function columns(cells, widths) {
    var out = '';
    for (var i = 0; i < cells.length; i++) {
      out += padRight(cells[i], widths[i] != null ? widths[i] : 0);
    }
    return out;
  }

  // Wrap a list of word-ish tokens (already including their own trailing separator)
  // into lines no wider than `width` columns, for help-list word wrapping (IOS-BEHAVIOR §6.3).
  function joinWrapped(tokens, width) {
    width = width || 80;
    var lines = [];
    var line = '';
    tokens.forEach(function (tok) {
      if (line.length > 0 && line.length + tok.length > width) {
        lines.push(line);
        line = '';
      }
      line += tok;
    });
    if (line.length) lines.push(line);
    return lines;
  }

  return { padRight: padRight, padLeft: padLeft, trimRight: trimRight, columns: columns, joinWrapped: joinWrapped };
});
