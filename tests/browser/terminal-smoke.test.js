// tests/browser/terminal-smoke.test.js — mounts the real sandbox and types through it (P1-14). [P1-14]
CT.define('tests/browser/terminal-smoke.test', ['app/main'], function (main) {
  'use strict';

  function type(sink, text) {
    text.split('').forEach(function (ch) {
      sink.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
    });
  }

  function pressEnter(sink) {
    sink.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }

  return {
    suite: 'terminal-smoke',
    env: 'browser',
    cases: [
      { name: 'mounting the sandbox and typing "enable" + Enter reaches "Router#"', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var sink = root.querySelector('.ct-input-sink');
          t.ok(sink, 'the hidden input sink is mounted');

          // First attach on a page load shows "Press RETURN to get started!" (IOS-BEHAVIOR §1);
          // a bare Enter wakes the console before any input is accepted.
          pressEnter(sink);
          type(sink, 'enable');
          pressEnter(sink);

          t.ok(root.textContent.indexOf('Router#') !== -1, 'the screen text contains "Router#" after enable');
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'Enter jumps back to the prompt after scrolling up through the output', run: function (t) {
        var root = document.createElement('div');
        root.style.cssText = 'width:700px;height:400px';
        document.body.appendChild(root);
        try {
          main.start(root);
          var sink = root.querySelector('.ct-input-sink');
          pressEnter(sink);
          type(sink, 'enable');
          pressEnter(sink);
          type(sink, 'terminal length 0');
          pressEnter(sink);
          for (var i = 0; i < 3; i++) { type(sink, 'show running-config'); pressEnter(sink); }
          var screen = root.querySelector('.ct-pane:not([hidden]) .ct-screen');
          t.ok(screen.scrollHeight > screen.clientHeight, 'the output is taller than the window');
          screen.scrollTop = 0;
          screen.dispatchEvent(new Event('scroll'));
          type(sink, 'x');
          t.ok(screen.scrollTop + screen.clientHeight >= screen.scrollHeight - 4, 'typing while scrolled up jumps to the cursor');
          screen.scrollTop = 0;
          screen.dispatchEvent(new Event('scroll'));
          pressEnter(sink);
          t.ok(screen.scrollTop + screen.clientHeight >= screen.scrollHeight - 4, 'Enter while scrolled up jumps to the cursor');
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'a selection in the terminal survives redraws, so it can be copied', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var sink = root.querySelector('.ct-input-sink');
          pressEnter(sink);
          type(sink, 'enable');
          pressEnter(sink);
          var committed = root.querySelector('.ct-pane:not([hidden]) .ct-committed');
          var range = document.createRange();
          range.setStart(committed.firstChild, 0);
          range.setEnd(committed.firstChild, 5);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          var before = String(sel);
          t.ok(before.length === 5, 'five characters are selected');
          // A key that changes nothing still re-renders the screen, as the 250 ms refresh does.
          sink.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
          t.equal(String(window.getSelection()), before, 'the selection is still there after a redraw');
          sel.removeAllRanges();
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'right-click with nothing selected is taken over for paste; with a selection it keeps the normal menu', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var screen = root.querySelector('.ct-pane:not([hidden]) .ct-screen');
          var none = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
          window.getSelection().removeAllRanges();
          screen.dispatchEvent(none);
          t.equal(none.defaultPrevented, !!(navigator.clipboard && navigator.clipboard.readText), 'paste takes the right-click when the clipboard API exists');
          var range = document.createRange();
          range.selectNodeContents(root.querySelector('.ct-pane:not([hidden]) .ct-committed'));
          window.getSelection().addRange(range);
          var some = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
          screen.dispatchEvent(some);
          t.ok(!some.defaultPrevented, 'with a selection the normal menu (with Copy) stays');
          window.getSelection().removeAllRanges();
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'Ctrl-C with no selection aborts the line and shows a fresh prompt', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var sink = root.querySelector('.ct-input-sink');
          pressEnter(sink);
          type(sink, 'enable');
          sink.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }));

          var text = root.querySelector('.ct-pane:not([hidden]) .ct-screen').textContent;
          t.ok(text.indexOf('enable^C') !== -1, 'the aborted line is echoed with ^C');
          t.ok(/Router>\s*$/.test(text), 'a fresh "Router>" prompt follows');
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'copying a page selection puts that text on the clipboard, not the empty sink', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var screen = root.querySelector('.ct-screen');
          var range = document.createRange();
          range.selectNodeContents(screen);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);

          var sink = root.querySelector('.ct-input-sink');
          var dt = new DataTransfer();
          var evt = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true });
          sink.dispatchEvent(evt);

          t.ok(evt.defaultPrevented, 'the sink\'s own (empty) copy is suppressed');
          t.equal(dt.getData('text/plain'), String(window.getSelection()), 'the clipboard gets the page selection');
        } finally {
          window.getSelection().removeAllRanges();
          document.body.removeChild(root);
        }
      } },
      { name: 'clicking elsewhere on the page hands keyboard focus back to the terminal', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var sink = root.querySelector('.ct-input-sink');
          var other = document.createElement('button');
          root.appendChild(other);
          other.focus();
          t.ok(document.activeElement !== sink, 'focus was taken away');
          other.click();
          t.ok(document.activeElement === sink, 'the next click returns it');
        } finally {
          document.body.removeChild(root);
        }
      } },
      { name: 'Escape leaves the terminal, returns to it, and closes a dialog', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        var app = main.start(root);
        function esc() { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
        try {
          var sink = root.querySelector('.ct-input-sink');
          sink.focus();
          esc();
          t.ok(document.activeElement === root.querySelector('.ct-nav-active'), 'focus is on the toolbar');
          esc();
          t.ok(document.activeElement === sink, 'and back');
          Array.prototype.filter.call(root.querySelectorAll('button'), function (b) { return b.textContent === 'Settings'; })[0].click();
          t.ok(document.activeElement.closest('.ct-modal'), 'focus moved into the dialog');
          esc();
          t.ok(!root.querySelector('.ct-modal'), 'dialog closed');
          t.ok(document.activeElement === sink, 'focus returned to the terminal');
        } finally {
          app.dispose();
          document.body.removeChild(root);
        }
      } },
      { name: 'an ambiguous Tab flashes the input line', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        var app = main.start(root);
        try {
          var sink = root.querySelector('.ct-input-sink');
          pressEnter(sink);
          type(sink, 'e');
          sink.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
          t.ok(root.querySelector('.ct-screen').classList.contains('ct-bell'));
        } finally {
          app.dispose();
          document.body.removeChild(root);
        }
      } },
      { name: 'a beforeunload guard is armed when confirmBeforeClose is on', run: function (t) {
        var root = document.createElement('div');
        document.body.appendChild(root);
        try {
          main.start(root);
          var evt = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(evt);
          t.ok(evt.defaultPrevented, 'closing is guarded by default');
        } finally {
          document.body.removeChild(root);
        }
      } }
    ]
  };
});
