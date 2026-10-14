// tests/unit/engine-line-editor.test.js — pure {buffer,cursor} editing action tests. [P1-08]
CT.define('tests/unit/engine-line-editor.test', ['engine/line-editor'], function (editor) {
  'use strict';

  function s(buffer, cursor) { return { buffer: buffer, cursor: cursor }; }

  return {
    suite: 'engine-line-editor',
    env: 'any',
    cases: [
      { name: 'insert at cursor', run: function (t) { t.deepEqual(editor.insert(s('sh int', 2), 'ow'), s('show int', 4)); } },
      { name: 'backspace removes the char left of the cursor', run: function (t) { t.deepEqual(editor.backspace(s('show', 4)), s('sho', 3)); } },
      { name: 'backspace at column 0 is a no-op', run: function (t) { t.deepEqual(editor.backspace(s('show', 0)), s('show', 0)); } },
      { name: 'deleteChar removes the char at the cursor', run: function (t) { t.deepEqual(editor.deleteChar(s('show', 0)), s('how', 0)); } },
      { name: 'home / end (Ctrl-A / Ctrl-E)', run: function (t) {
        t.deepEqual(editor.home(s('show ip int', 7)), s('show ip int', 0));
        t.deepEqual(editor.end(s('show ip int', 0)), s('show ip int', 11));
      } },
      { name: 'left / right move by one character', run: function (t) {
        t.deepEqual(editor.left(s('abc', 2)), s('abc', 1));
        t.deepEqual(editor.right(s('abc', 1)), s('abc', 2));
        t.deepEqual(editor.right(s('abc', 3)), s('abc', 3));
      } },
      { name: 'wordLeft / wordRight skip whole words (and the space between them)', run: function (t) {
        t.equal(editor.wordLeft(s('show ip interface', 17)).cursor, 8);
        t.equal(editor.wordRight(s('show ip interface', 0)).cursor, 5);
      } },
      { name: 'killToEnd (Ctrl-K) truncates after the cursor', run: function (t) { t.deepEqual(editor.killToEnd(s('show ip int', 4)), s('show', 4)); } },
      { name: 'killToStart (Ctrl-U) removes everything before the cursor', run: function (t) { t.deepEqual(editor.killToStart(s('show ip int', 5)), s('ip int', 0)); } },
      { name: 'deleteWordLeft (Ctrl-W) removes just the word left of the cursor (surrounding spaces on both sides are kept)', run: function (t) {
        // "show ip int", cursor right after "ip" (index 7) -> removes "ip", leaving the space
        // before it (from "show ") and the space after it (from " int") both intact.
        t.deepEqual(editor.deleteWordLeft(s('show ip int', 7)), s('show  int', 5));
      } },
      { name: 'clear resets to an empty buffer', run: function (t) { t.deepEqual(editor.clear(), s('', 0)); } },
      { name: 'setBuffer places the cursor at the end', run: function (t) { t.deepEqual(editor.setBuffer('hostname'), s('hostname', 8)); } }
    ]
  };
});
