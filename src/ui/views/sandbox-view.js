// src/ui/views/sandbox-view.js — single-router sandbox: one terminal, mounted into the app shell. [P1-14]
CT.define('ui/views/sandbox-view', ['ui/terminal/terminal-view', 'ui/terminal/keymap'], function (terminalView, keymap) {
  'use strict';

  function mount(shell, session) {
    var view = terminalView.create(shell.content, session);

    function tick() {
      view.render();
      shell.setAbortVisible(session.jobActive());
    }

    keymap.attach(view.sink, session, tick);
    shell.onAbort(function () { session.breakKey(); tick(); view.focus(); });
    view.el.addEventListener('mousedown', function () { view.focus(); });

    // Keys only reach the session through the hidden sink, so a click anywhere else on the page
    // (or returning to the tab) must hand focus back — except while the user is selecting text to
    // copy, or working inside a dialog.
    function refocus() {
      if (document.querySelector('.ct-modal-overlay')) return;
      if (window.getSelection && String(window.getSelection()).length > 0) return;
      view.focus();
    }
    document.addEventListener('click', refocus);
    window.addEventListener('focus', refocus);

    session.attach();
    tick();
    view.focus();

    return { render: tick, focus: view.focus };
  }

  return { mount: mount };
});
