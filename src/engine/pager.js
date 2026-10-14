// src/engine/pager.js — slices command/help output into IOS "--More--" pages. [P1-09]
// Pure helpers: engine/session.js owns the actual pause/resume state machine and the
// "erase the --More-- in place" bookkeeping (IOS-BEHAVIOR §10, ARCHITECTURE §6.11).
CT.define('engine/pager', [], function () {
  'use strict';

  var MORE_TEXT = ' --More-- ';

  // `length` 0 disables paging (show everything). Otherwise a page holds length-1 lines,
  // leaving the last screen row for " --More-- ".
  function pageSize(length) {
    return length ? Math.max(length - 1, 1) : Infinity;
  }

  function slice(lines, size) {
    if (lines.length <= size) return { shown: lines, rest: [] };
    return { shown: lines.slice(0, size), rest: lines.slice(size) };
  }

  // First screenful, and what Space shows next: both a full page (length-1 lines).
  function firstPage(lines, length) {
    return slice(lines, pageSize(length));
  }

  function spacePage(lines, length) {
    return slice(lines, pageSize(length));
  }

  // Enter shows exactly one more line.
  function onePage(lines) {
    return slice(lines, 1);
  }

  return { MORE_TEXT: MORE_TEXT, pageSize: pageSize, firstPage: firstPage, spacePage: spacePage, onePage: onePage };
});
