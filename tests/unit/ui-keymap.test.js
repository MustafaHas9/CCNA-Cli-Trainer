// tests/unit/ui-keymap.test.js — keymap.actionFor: synthetic key events to action names (P1-14). [P1-14]
CT.define('tests/unit/ui-keymap.test', ['ui/terminal/keymap'], function (keymap) {
  'use strict';

  return {
    suite: 'ui-keymap',
    env: 'any',
    cases: [
      { name: 'Ctrl-A -> cursor-home', run: function (t) {
        t.equal(keymap.actionFor({ key: 'a', ctrlKey: true }), 'cursor-home');
      } },

      { name: 'Ctrl-Backspace -> delete-word-left', run: function (t) {
        t.equal(keymap.actionFor({ key: 'Backspace', ctrlKey: true }), 'delete-word-left');
      } },

      { name: '"?" -> help', run: function (t) {
        t.equal(keymap.actionFor({ key: '?' }), 'help');
      } },

      { name: 'Tab -> complete', run: function (t) {
        t.equal(keymap.actionFor({ key: 'Tab' }), 'complete');
      } },

      { name: 'Ctrl-Shift-6 -> break', run: function (t) {
        t.equal(keymap.actionFor({ key: '6', ctrlKey: true, shiftKey: true }), 'break');
        t.equal(keymap.actionFor({ key: '^', ctrlKey: true, shiftKey: true }), 'break');
      } },

      { name: 'Ctrl-C with a selection -> null (let the browser copy)', run: function (t) {
        t.equal(keymap.actionFor({ key: 'c', ctrlKey: true }, function () { return true; }), null);
      } },

      { name: 'Ctrl-C with no selection -> control-c', run: function (t) {
        t.equal(keymap.actionFor({ key: 'c', ctrlKey: true }, function () { return false; }), 'control-c');
      } },

      { name: 'Enter -> submit, a plain letter -> insert:<char>', run: function (t) {
        t.equal(keymap.actionFor({ key: 'Enter' }), 'submit');
        t.equal(keymap.actionFor({ key: 'g' }), 'insert:g');
      } },

      { name: 'arrows and Home/End/Backspace/Delete map without modifiers', run: function (t) {
        t.equal(keymap.actionFor({ key: 'ArrowUp' }), 'history-up');
        t.equal(keymap.actionFor({ key: 'ArrowDown' }), 'history-down');
        t.equal(keymap.actionFor({ key: 'ArrowLeft' }), 'cursor-left');
        t.equal(keymap.actionFor({ key: 'ArrowRight' }), 'cursor-right');
        t.equal(keymap.actionFor({ key: 'Home' }), 'cursor-home');
        t.equal(keymap.actionFor({ key: 'End' }), 'cursor-end');
        t.equal(keymap.actionFor({ key: 'Backspace' }), 'backspace');
        t.equal(keymap.actionFor({ key: 'Delete' }), 'delete-char');
      } },

      { name: 'Ctrl-6 without Shift is not break (bell)', run: function (t) {
        t.equal(keymap.actionFor({ key: '6', ctrlKey: true }), null);
      } },

      { name: 'an Alt- or Meta-modified key is left to the browser', run: function (t) {
        t.equal(keymap.actionFor({ key: 'a', altKey: true }), null);
        t.equal(keymap.actionFor({ key: 'a', metaKey: true }), null);
      } },

      { name: 'dispatch() calls the matching session method and reports whether it handled the key', run: function (t) {
        var calls = [];
        var fakeSession = {
          moveHome: function () { calls.push('moveHome'); },
          insertChar: function (ch) { calls.push('insertChar:' + ch); }
        };
        t.equal(keymap.dispatch(fakeSession, 'cursor-home'), true);
        t.equal(keymap.dispatch(fakeSession, 'insert:g'), true);
        t.equal(keymap.dispatch(fakeSession, null), false);
        t.deepEqual(calls, ['moveHome', 'insertChar:g']);
      } },

      { name: 'feedText() runs a multi-line paste one line at a time, submitting between lines', run: function (t) {
        var calls = [];
        var fakeSession = {
          insertChar: function (ch) { calls.push('char:' + ch); },
          submit: function () { calls.push('submit'); }
        };
        keymap.feedText(fakeSession, 'ab\ncd');
        t.deepEqual(calls, ['char:a', 'char:b', 'submit', 'char:c', 'char:d']);
      } }
    ]
  };
});
