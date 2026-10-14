// src/engine/history.js — per-bucket (exec/config) command history, IOS-style (default size 10). [P1-08]
CT.define('engine/history', [], function () {
  'use strict';

  function create(maxSize) {
    return { items: [], maxSize: maxSize == null ? 10 : maxSize, cursor: null, draft: null };
  }

  function push(h, line) {
    if (!line) return;
    h.items.push(line);
    while (h.items.length > h.maxSize) h.items.shift();
    h.cursor = null;
    h.draft = null;
  }

  function setMaxSize(h, n) {
    h.maxSize = n;
    while (h.items.length > h.maxSize) h.items.shift();
  }

  // Up / Ctrl-P
  function prev(h, currentBuffer) {
    if (h.items.length === 0) return currentBuffer;
    if (h.cursor === null) {
      h.draft = currentBuffer;
      h.cursor = h.items.length - 1;
    } else if (h.cursor > 0) {
      h.cursor--;
    }
    return h.items[h.cursor];
  }

  // Down / Ctrl-N
  function next(h) {
    if (h.cursor === null) return null;
    if (h.cursor >= h.items.length - 1) {
      var d = h.draft;
      h.cursor = null;
      h.draft = null;
      return d;
    }
    h.cursor++;
    return h.items[h.cursor];
  }

  function list(h) { return h.items.slice(); }

  return { create: create, push: push, setMaxSize: setMaxSize, prev: prev, next: next, list: list };
});
