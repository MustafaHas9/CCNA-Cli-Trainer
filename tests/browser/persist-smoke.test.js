// tests/browser/persist-smoke.test.js — a configured hostname survives a simulated page reload (P1-15). [P1-15]
CT.define('tests/browser/persist-smoke.test', ['app/main', 'store/storage'], function (main, storage) {
  'use strict';

  function press(sink, key) { sink.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true })); }
  function line(sink, text) { text.split('').forEach(function (ch) { press(sink, ch); }); press(sink, 'Enter'); }

  function wipe() {
    var s = storage.create();
    s.keys().filter(function (k) { return k.indexOf('ccnaTrainer:') === 0; }).forEach(function (k) { s.remove(k); });
  }

  function mount() {
    var root = document.createElement('div');
    document.body.appendChild(root);
    main.start(root);
    return { root: root, sink: root.querySelector('.ct-input-sink') };
  }

  return {
    suite: 'persist-smoke',
    env: 'browser',
    cases: [
      { name: 'hostname configured in one page load is there after the next load', run: function (t) {
        wipe();
        var first = mount();
        var second = null;
        try {
          press(first.sink, 'Enter');
          line(first.sink, 'enable');
          line(first.sink, 'configure terminal');
          line(first.sink, 'hostname Persisted');
          window.dispatchEvent(new Event('pagehide'));
          document.body.removeChild(first.root);

          second = mount();
          press(second.sink, 'Enter');
          t.ok(second.root.textContent.indexOf('Persisted>') !== -1, 'the saved hostname is in the prompt');
        } finally {
          if (first.root.parentNode) document.body.removeChild(first.root);
          if (second) document.body.removeChild(second.root);
          wipe();
        }
      } },

      { name: 'the Backup button shows the indicator and opens the backup dialog', run: function (t) {
        wipe();
        var m = mount();
        try {
          var buttons = Array.prototype.slice.call(m.root.querySelectorAll('.ct-toolbar .ct-btn'));
          var backupBtn = buttons.filter(function (b) { return b.textContent.indexOf('Backup') === 0; })[0];
          t.ok(backupBtn, 'a Backup button is in the toolbar');
          t.equal(backupBtn.textContent, 'Backup · never');
          backupBtn.click();
          t.ok(m.root.querySelector('.ct-modal'), 'the dialog opened');
          t.ok(m.root.textContent.indexOf('Download backup file') !== -1);
        } finally {
          document.body.removeChild(m.root);
          wipe();
        }
      } }
    ]
  };
});
