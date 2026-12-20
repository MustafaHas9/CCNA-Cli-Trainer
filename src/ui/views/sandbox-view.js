// src/ui/views/sandbox-view.js — the lab sandbox: topology picture on top, one terminal tab per device below. [P1-14, P2-06, P2-10, P3-05]
CT.define('ui/views/sandbox-view', [
  'ui/dom', 'ui/terminal/terminal-view', 'ui/terminal/keymap', 'ui/canvas/topology-view', 'ui/dialogs/reset-dialog'
], function (dom, terminalView, keymap, topologyView, resetDialog) {
  'use strict';

  // opts: { terminals: [{ id, title(): string, session }], snapshot(): topology snapshot (ui/canvas/topology-view),
  //         onResetDevice(id, factory), onResetLab(), tightDiagram (frame the picture on its content), onDiagramFit(w, h) }
  function mount(shell, opts) {
    var root = dom.h('div', { className: 'ct-sandbox' });
    var canvasHost = dom.h('div', { className: 'ct-canvas-host' });
    var tabBar = dom.h('div', { className: 'ct-tabs', role: 'tablist' });
    var panes = dom.h('div', { className: 'ct-panes' });
    root.appendChild(canvasHost);
    root.appendChild(tabBar);
    root.appendChild(panes);
    shell.content.appendChild(root);

    var topology = topologyView.create(canvasHost, { onSelect: function (id) { activate(id); }, tight: !!opts.tightDiagram, onFit: opts.onDiagramFit });
    var entries = {};
    var activeId = null;
    var lastSnapshot = '';

    function render() {
      opts.terminals.forEach(function (t) {
        var e = entries[t.id];
        var seen = t.session.committedText().length;
        if (t.id === activeId) { e.view.render(); e.seen = seen; } else if (seen !== e.seen) e.unread = true;
        e.label.textContent = t.title();
        e.dot.hidden = !e.unread;
      });
      var snap = opts.snapshot();
      var json = JSON.stringify(snap) + activeId;
      if (json !== lastSnapshot) {
        lastSnapshot = json;
        topology.setActive(activeId);
        topology.render(snap);
      }
      shell.setAbortVisible(!!activeId && entries[activeId].session.jobActive());
    }

    function activate(id) {
      activeId = id;
      opts.terminals.forEach(function (t) {
        var e = entries[t.id];
        var on = t.id === id;
        e.pane.hidden = !on;
        e.tab.className = 'ct-tab' + (on ? ' ct-tab-active' : '');
        e.tab.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var e = entries[id];
      e.unread = false;
      e.seen = e.session.committedText().length;
      render();
      e.view.focus();
    }

    opts.terminals.forEach(function (t) {
      var pane = dom.h('div', { className: 'ct-pane' });
      pane.hidden = true;
      panes.appendChild(pane);
      var view = terminalView.create(pane, t.session);
      // Registered before the keymap so the view is pinned again by the time it re-renders: Enter or a plain character jumps to the cursor.
      view.sink.addEventListener('keydown', function (e) { if (e.key === 'Enter' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) view.follow(); });
      keymap.attach(view.sink, t.session, render, view.bell);
      view.el.addEventListener('mousedown', function () { view.focus(); });
      // Right-click pastes, like PuTTY. With text selected the normal menu stays, so it can still be copied.
      view.el.addEventListener('contextmenu', function (e) {
        if (String(window.getSelection()).length > 0 || !navigator.clipboard || !navigator.clipboard.readText) return;
        e.preventDefault();
        navigator.clipboard.readText().then(function (text) { if (text) keymap.feedText(t.session, text, render); view.focus(); }, function () { /* clipboard blocked: nothing to paste */ });
      });

      var tab = dom.h('button', { className: 'ct-tab', type: 'button', role: 'tab' });
      var label = dom.h('span', { className: 'ct-tab-label' });
      var dot = dom.h('span', { className: 'ct-unread', title: 'New messages' }, '●');
      dot.hidden = true;
      tab.appendChild(label);
      tab.appendChild(dot);
      tab.addEventListener('click', function () { activate(t.id); });
      tabBar.appendChild(tab);

      entries[t.id] = { session: t.session, view: view, pane: pane, tab: tab, label: label, dot: dot, unread: false, seen: 0 };
      t.session.attach();
      entries[t.id].seen = t.session.committedText().length;
    });

    var controls = dom.h('div', { className: 'ct-tab-controls' });
    var resetDevice = dom.h('button', { className: 'ct-btn', type: 'button' }, 'Reset device');
    var resetLab = dom.h('button', { className: 'ct-btn', type: 'button' }, 'Reset lab');
    resetDevice.addEventListener('click', function () {
      var id = activeId;
      resetDialog.openDevice(shell.overlayHost, { title: entries[id].label.textContent, onConfirm: function (factory) { opts.onResetDevice(id, factory); render(); entries[id].view.focus(); } });
    });
    resetLab.addEventListener('click', function () {
      resetDialog.openLab(shell.overlayHost, { onConfirm: function () { opts.onResetLab(); } });
    });
    controls.appendChild(resetDevice);
    controls.appendChild(resetLab);
    if (opts.showResets !== false) tabBar.appendChild(controls);

    shell.onAbort(function () {
      if (!activeId) return;
      entries[activeId].session.breakKey();
      render();
      entries[activeId].view.focus();
    });

    // Keys only reach a session through its hidden sink, so a click anywhere else on the page (or returning to
    // the tab) hands focus back — except while text is selected to copy, or a dialog is open.
    function refocus() {
      if (!activeId || !root.getClientRects().length || document.querySelector('.ct-modal-overlay')) return;
      if (window.getSelection && String(window.getSelection()).length > 0) return;
      entries[activeId].view.focus();
    }
    document.addEventListener('click', refocus);
    window.addEventListener('focus', refocus);

    activate(opts.terminals[0].id);

    // Removes the page-level listeners and the view itself (used when a challenge lab is replaced).
    function destroy() {
      document.removeEventListener('click', refocus);
      window.removeEventListener('focus', refocus);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    return { render: render, activate: activate, destroy: destroy, focus: function () { if (activeId) entries[activeId].view.focus(); } };
  }

  return { mount: mount };
});
