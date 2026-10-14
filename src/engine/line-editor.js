// src/engine/line-editor.js — pure {buffer, cursor} editing actions for the input line. [P1-08]
CT.define('engine/line-editor', [], function () {
  'use strict';

  function insert(state, ch) {
    return { buffer: state.buffer.slice(0, state.cursor) + ch + state.buffer.slice(state.cursor), cursor: state.cursor + ch.length };
  }

  function backspace(state) {
    if (state.cursor === 0) return state;
    return { buffer: state.buffer.slice(0, state.cursor - 1) + state.buffer.slice(state.cursor), cursor: state.cursor - 1 };
  }

  function deleteChar(state) {
    if (state.cursor >= state.buffer.length) return state;
    return { buffer: state.buffer.slice(0, state.cursor) + state.buffer.slice(state.cursor + 1), cursor: state.cursor };
  }

  function home(state) { return { buffer: state.buffer, cursor: 0 }; }
  function end(state) { return { buffer: state.buffer, cursor: state.buffer.length }; }
  function left(state) { return { buffer: state.buffer, cursor: Math.max(0, state.cursor - 1) }; }
  function right(state) { return { buffer: state.buffer, cursor: Math.min(state.buffer.length, state.cursor + 1) }; }

  function wordLeftIndex(buffer, cursor) {
    var i = cursor;
    while (i > 0 && buffer.charAt(i - 1) === ' ') i--;
    while (i > 0 && buffer.charAt(i - 1) !== ' ') i--;
    return i;
  }

  function wordRightIndex(buffer, cursor) {
    var i = cursor;
    while (i < buffer.length && buffer.charAt(i) !== ' ') i++;
    while (i < buffer.length && buffer.charAt(i) === ' ') i++;
    return i;
  }

  function wordLeft(state) { return { buffer: state.buffer, cursor: wordLeftIndex(state.buffer, state.cursor) }; }
  function wordRight(state) { return { buffer: state.buffer, cursor: wordRightIndex(state.buffer, state.cursor) }; }

  function killToEnd(state) { return { buffer: state.buffer.slice(0, state.cursor), cursor: state.cursor }; }
  function killToStart(state) { return { buffer: state.buffer.slice(state.cursor), cursor: 0 }; }

  function deleteWordLeft(state) {
    var i = wordLeftIndex(state.buffer, state.cursor);
    return { buffer: state.buffer.slice(0, i) + state.buffer.slice(state.cursor), cursor: i };
  }

  function clear() { return { buffer: '', cursor: 0 }; }
  function setBuffer(text) { return { buffer: text, cursor: text.length }; }

  return {
    insert: insert, backspace: backspace, deleteChar: deleteChar,
    home: home, end: end, left: left, right: right,
    wordLeft: wordLeft, wordRight: wordRight,
    killToEnd: killToEnd, killToStart: killToStart, deleteWordLeft: deleteWordLeft,
    clear: clear, setBuffer: setBuffer
  };
});
