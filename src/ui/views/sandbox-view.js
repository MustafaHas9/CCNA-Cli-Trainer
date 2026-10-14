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

    session.attach();
    tick();
    view.focus();

    return { render: tick, focus: view.focus };
  }

  return { mount: mount };
});
