// src/ui/terminal/keymap.js — maps keyboard events to session action names (IOS-BEHAVIOR §8). [P1-14]
// `actionFor` is pure (no DOM): it takes an event-shaped object plus an optional `hasSelection`
// predicate, and returns an action name or null (bell / let the browser handle it). `attach` wires
// real keydown/paste events on an element to a session using those names. Ctrl-W/T/N/Tab and
// Ctrl+PgUp/PgDn are reserved by Edge and never reach us; Ctrl+Backspace stands in for Ctrl-W.
CT.define('ui/terminal/keymap', [], function () {
  'use strict';

  var CTRL_ACTIONS = {
    a: 'cursor-home', e: 'cursor-end', b: 'cursor-left', f: 'cursor-right',
    k: 'kill-to-end', u: 'kill-to-start', x: 'kill-to-start',
    p: 'history-up', n: 'history-down',
    z: 'control-z', r: 'redisplay', l: 'redisplay'
  };

  var PLAIN_ACTIONS = {
    ArrowUp: 'history-up', ArrowDown: 'history-down', ArrowLeft: 'cursor-left', ArrowRight: 'cursor-right',
    Home: 'cursor-home', End: 'cursor-end', Backspace: 'backspace', Delete: 'delete-char'
  };

  function defaultHasSelection() {
    return typeof window !== 'undefined' && !!window.getSelection && String(window.getSelection()).length > 0;
  }

  // actionFor(e, hasSelection?) -> action name | null. `e` needs key/ctrlKey/altKey/metaKey/shiftKey.
  function actionFor(e, hasSelection) {
    hasSelection = hasSelection || defaultHasSelection;

    if (e.key === 'Enter') return 'submit';
    if (e.key === 'Tab') return 'complete';
    if (e.key === '?') return 'help';

    if (e.ctrlKey && !e.altKey && !e.metaKey) {
      // Shift turns the key into '^' on a US layout; `code` covers other layouts (IOS-BEHAVIOR §8).
      if (e.shiftKey && (e.key === '6' || e.key === '^' || e.code === 'Digit6')) return 'break';
      if (e.key === '6') return null;
      if (e.key === 'Backspace') return 'delete-word-left';
      if (e.key === 'ArrowLeft') return 'word-left';
      if (e.key === 'ArrowRight') return 'word-right';
      if (e.key.toLowerCase() === 'c') return hasSelection() ? null : 'control-c';
      var lower = e.key.toLowerCase();
      return CTRL_ACTIONS[lower] || null;
    }

    if (PLAIN_ACTIONS[e.key]) return PLAIN_ACTIONS[e.key];
    if (e.key === 'Escape') return null;

    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) return 'insert:' + e.key;
    return null;
  }

  var ACTION_METHODS = {
    'submit': 'submit', 'complete': 'tab', 'help': 'help',
    'cursor-home': 'moveHome', 'cursor-end': 'moveEnd', 'cursor-left': 'moveLeft', 'cursor-right': 'moveRight',
    'kill-to-end': 'killToEnd', 'kill-to-start': 'killToStart',
    'history-up': 'historyUp', 'history-down': 'historyDown',
    'control-z': 'controlZ', 'control-c': 'controlC', 'break': 'breakKey',
    'backspace': 'backspace', 'delete-char': 'deleteChar', 'delete-word-left': 'deleteWordLeft',
    'word-left': 'wordLeft', 'word-right': 'wordRight',
    'redisplay': null
  };

  function dispatch(session, action) {
    if (!action) return false;
    if (action.indexOf('insert:') === 0) { session.insertChar(action.slice(7)); return true; }
    var method = ACTION_METHODS[action];
    if (!method) return action === 'redisplay';
    return session[method]() === 'bell' ? 'bell' : true;
  }

  // Multi-line paste feeds lines one by one, as a terminal would (ARCH §1's "Do" for P1-14).
  function feedText(session, text, onAfter) {
    var lines = text.replace(/\r\n/g, '\n').split('\n');
    lines.forEach(function (line, i) {
      for (var c = 0; c < line.length; c++) session.insertChar(line.charAt(c));
      if (i < lines.length - 1) session.submit();
    });
    if (onAfter) onAfter();
  }

  function attach(el, session, onAfter, onBell) {
    el.addEventListener('keydown', function (e) {
      var action = actionFor(e);
      var handled = dispatch(session, action);
      if (handled) e.preventDefault();
      onAfter();
      if (handled === 'bell' && onBell) onBell();
    });
    el.addEventListener('paste', function (e) {
      if (!e.clipboardData) return;
      e.preventDefault();
      feedText(session, e.clipboardData.getData('text'), onAfter);
    });
    // The focused element owns the native copy, but focus always sits on the hidden, textless
    // sink (never on the visibly-selected <pre>) — so without this, Ctrl-C-with-a-selection
    // would copy nothing. Supply the real page selection instead.
    el.addEventListener('copy', function (e) {
      var text = defaultHasSelection() ? String(window.getSelection()) : '';
      if (!text || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', text);
    });
  }

  return { actionFor: actionFor, dispatch: dispatch, feedText: feedText, attach: attach };
});
