// src/engine/pipe.js — output modifiers: include/exclude/begin/section with regex patterns. [P1-09]
// Applied before paging (ARCHITECTURE §6.11). IOS-BEHAVIOR §10.
CT.define('engine/pipe', [], function () {
  'use strict';

  function compile(pattern) {
    try { return new RegExp(pattern); } catch (e) { return null; }
  }

  // section: a matching line plus its indented children (lines that start with whitespace),
  // up to the next non-indented line.
  function section(lines, re) {
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      if (!re.test(lines[i])) continue;
      out.push(lines[i]);
      var j = i + 1;
      while (j < lines.length && /^\s/.test(lines[j])) { out.push(lines[j]); j++; }
    }
    return out;
  }

  function begin(lines, re) {
    for (var i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) return lines.slice(i);
    }
    return [];
  }

  // apply(lines, modifier, pattern) -> { lines } or { error: true }
  function apply(lines, modifier, pattern) {
    var re = compile(pattern);
    if (!re) return { error: true };
    if (modifier === 'include') return { lines: lines.filter(function (l) { return re.test(l); }) };
    if (modifier === 'exclude') return { lines: lines.filter(function (l) { return !re.test(l); }) };
    if (modifier === 'begin') return { lines: begin(lines, re) };
    if (modifier === 'section') return { lines: section(lines, re) };
    return { error: true };
  }

  return { apply: apply };
});
