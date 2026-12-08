// src/ui/app-shell.js — page chrome: toolbar (Abort, Keys popover) around a content area. [P1-14, P1-15, P3-05]
CT.define('ui/app-shell', ['ui/dom', 'ui/keyboard-nav'], function (dom, keyboardNav) {
  'use strict';

  // IOS-BEHAVIOR §8 (keys the trainer actually handles, as delivered by Edge).
  var KEY_ROWS = [
    ['Ctrl+A / Home', 'Start of line'],
    ['Ctrl+E / End', 'End of line'],
    ['Ctrl+B / ←', 'Back one character'],
    ['Ctrl+F / →', 'Forward one character'],
    ['Ctrl+← / Ctrl+→', 'Back / forward one word'],
    ['Backspace', 'Delete character left'],
    ['Delete', 'Delete character at cursor'],
    ['Ctrl+K', 'Delete to end of line'],
    ['Ctrl+U / Ctrl+X', 'Delete to start of line'],
    ['Ctrl+Backspace', 'Delete word left (Ctrl+W is reserved by Edge)'],
    ['↑ / Ctrl+P', 'Previous history'],
    ['↓ / Ctrl+N', 'Next history'],
    ['Ctrl+R / Ctrl+L', 'Redisplay line'],
    ['Ctrl+Z', 'End configuration mode'],
    ['Ctrl+C', 'Abort the line (or copy, with a selection)'],
    ['Ctrl+Shift+6', 'Break (stop a running job)'],
    ['Tab', 'Complete'],
    ['?', 'Help'],
    ['Esc', 'Leave the terminal (Tab then moves between buttons) / return to it / close a dialog'],
    ['Ctrl+V / right-click', 'Paste (multi-line runs one line at a time)']
  ];

  function buildKeysPopover() {
    var pop = dom.h('div', { className: 'ct-keys-popover' });
    pop.hidden = true;
    pop.appendChild(dom.h('h2', { className: 'ct-keys-title' }, 'Keys'));
    var list = dom.h('div', { className: 'ct-keys-list' });
    KEY_ROWS.forEach(function (row) {
      var r = dom.h('div', { className: 'ct-keys-row' });
      r.appendChild(dom.h('span', { className: 'ct-keys-key' }, row[0]));
      r.appendChild(dom.h('span', { className: 'ct-keys-desc' }, row[1]));
      list.appendChild(r);
    });
    pop.appendChild(list);
    return pop;
  }

  function create(root) {
    dom.clear(root);
    var shell = dom.h('div', { className: 'ct-shell' });
    var toolbar = dom.h('div', { className: 'ct-toolbar' });
    var title = dom.h('span', { className: 'ct-title' }, 'CCNA CLI Trainer');
    var keysBtn = dom.h('button', { className: 'ct-btn ct-keys-toggle', type: 'button' }, 'Keys');
    var abortBtn = dom.h('button', { className: 'ct-btn ct-abort', type: 'button' }, 'Abort (Ctrl+Shift+6)');
    abortBtn.hidden = true;
    var keysPopover = buildKeysPopover();

    var navAnchor = dom.h('span', { className: 'ct-nav-anchor' });
    toolbar.appendChild(title);
    toolbar.appendChild(navAnchor);
    toolbar.appendChild(keysBtn);
    toolbar.appendChild(abortBtn);

    var bannerHost = dom.h('div', { className: 'ct-banners' });
    var content = dom.h('div', { className: 'ct-content' });

    shell.appendChild(toolbar);
    shell.appendChild(bannerHost);
    shell.appendChild(keysPopover);
    shell.appendChild(content);
    root.appendChild(shell);

    keysBtn.addEventListener('click', function () { keysPopover.hidden = !keysPopover.hidden; });
    var detachKeys = keyboardNav.attach(shell, keysPopover);

    return {
      dispose: detachKeys,
      content: content,
      bannerHost: bannerHost,
      overlayHost: shell,
      addButton: function (label, onClick) {
        var b = dom.h('button', { className: 'ct-btn', type: 'button' }, label);
        b.addEventListener('click', onClick);
        toolbar.insertBefore(b, keysBtn);
        return b;
      },
      // A navigation tab right after the title; returns { button, setActive(bool) }.
      addNav: function (label, onClick) {
        var b = dom.h('button', { className: 'ct-btn ct-nav', type: 'button' }, label);
        b.addEventListener('click', onClick);
        toolbar.insertBefore(b, navAnchor);
        return { button: b, setActive: function (on) { b.className = 'ct-btn ct-nav' + (on ? ' ct-nav-active' : ''); } };
      },
      setAbortVisible: function (visible) { abortBtn.hidden = !visible; },
      onAbort: function (fn) { abortBtn.addEventListener('click', fn); }
    };
  }

  return { create: create };
});
