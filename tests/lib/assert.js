// tests/lib/assert.js — assertion helpers and transcript screen comparison used by all test suites. [P1-02]
CT.define('tests/lib/assert', [], function () {
  'use strict';

  function AssertionError(message) {
    var e = new Error(message);
    e.name = 'AssertionError';
    return e;
  }

  function fmt(v) {
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function equal(actual, expected, msg) {
    if (actual !== expected) {
      throw new AssertionError((msg ? msg + ': ' : '') + 'expected ' + fmt(expected) + ' but got ' + fmt(actual));
    }
  }

  function deepEqualInner(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b) return false;
    if (a === null || b === null) return a === b;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (!deepEqualInner(a[i], b[i])) return false;
      return true;
    }
    if (typeof a === 'object') {
      var ak = Object.keys(a).sort();
      var bk = Object.keys(b).sort();
      if (ak.length !== bk.length) return false;
      for (var j = 0; j < ak.length; j++) {
        if (ak[j] !== bk[j]) return false;
        if (!deepEqualInner(a[ak[j]], b[bk[j]])) return false;
      }
      return true;
    }
    return a === b;
  }

  function deepEqual(actual, expected, msg) {
    if (!deepEqualInner(actual, expected)) {
      throw new AssertionError((msg ? msg + ': ' : '') + 'expected ' + fmt(expected) + ' but got ' + fmt(actual));
    }
  }

  function ok(value, msg) {
    if (!value) throw new AssertionError(msg || ('expected a truthy value but got ' + fmt(value)));
  }

  function match(str, re, msg) {
    if (typeof str !== 'string' || !re.test(str)) {
      throw new AssertionError((msg ? msg + ': ' : '') + fmt(str) + ' did not match ' + re);
    }
  }

  function throws(fn, re, msg) {
    var threw = null;
    try { fn(); } catch (e) { threw = e; }
    if (!threw) throw new AssertionError((msg ? msg + ': ' : '') + 'expected function to throw');
    if (re && !re.test(threw.message)) {
      throw new AssertionError((msg ? msg + ': ' : '') + 'expected error matching ' + re + ' but got "' + threw.message + '"');
    }
    return threw;
  }

  // ---- transcript screen comparison (used from Phase 1 transcript tests onward) ----

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function normalizeScreen(text, exactWhitespace) {
    var lines = text.replace(/\r\n/g, '\n').split('\n');
    if (!exactWhitespace) lines = lines.map(function (l) { return l.replace(/[ \t]+$/, ''); });
    return lines;
  }

  function trimBlankEdges(lines, trimLeading) {
    var start = 0;
    var end = lines.length;
    if (trimLeading) while (start < end && lines[start] === '') start++;
    while (end > start && lines[end - 1] === '') end--;
    return lines.slice(start, end);
  }

  function lineMatches(actualLine, expectedLine) {
    if (expectedLine.indexOf('{{*}}') === -1) return actualLine === expectedLine;
    var parts = expectedLine.split('{{*}}').map(escapeRegExp);
    var re = new RegExp('^' + parts.join('[\\s\\S]*?') + '$');
    return re.test(actualLine);
  }

  function screenMatchesBlock(actualLines, expectedLines) {
    var ai = 0;
    var ei = 0;
    while (ei < expectedLines.length) {
      if (expectedLines[ei] === '{{...}}') {
        ei++;
        if (ei >= expectedLines.length) return true;
        for (var skip = 0; ai + skip <= actualLines.length; skip++) {
          if (screenMatchesBlock(actualLines.slice(ai + skip), expectedLines.slice(ei))) return true;
        }
        return false;
      }
      if (ai >= actualLines.length) return false;
      if (!lineMatches(actualLines[ai], expectedLines[ei])) return false;
      ai++; ei++;
    }
    return ai === actualLines.length;
  }

  function visible(line) { return line.replace(/ /g, '·'); }

  function screenDiff(actualLines, expectedLines, tail) {
    var out = [tail ? 'screen does not end with the expected block' : 'screen does not match the expected block'];
    out.push('--- expected ---');
    expectedLines.forEach(function (l) { out.push(visible(l)); });
    out.push('--- actual (last 30 lines) ---');
    actualLines.slice(-30).forEach(function (l) { out.push(visible(l)); });
    return out.join('\n');
  }

  function screen(actual, expected, opts) {
    opts = opts || {};
    var exact = !!opts.exactWhitespace;
    var matchMode = opts.match || 'full';
    var actualLines = trimBlankEdges(normalizeScreen(actual, exact), false);
    var expectedLines = trimBlankEdges(normalizeScreen(expected, exact), true);

    if (matchMode === 'full') {
      if (!screenMatchesBlock(actualLines, expectedLines)) {
        throw new AssertionError(screenDiff(actualLines, expectedLines, false));
      }
      return;
    }
    for (var start = 0; start <= actualLines.length; start++) {
      if (screenMatchesBlock(actualLines.slice(start), expectedLines)) return;
    }
    throw new AssertionError(screenDiff(actualLines, expectedLines, true));
  }

  return {
    equal: equal, deepEqual: deepEqual, ok: ok, match: match, throws: throws, screen: screen,
    AssertionError: AssertionError
  };
});
