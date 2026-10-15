// tests/browser/persist-smoke.test.js — a configured hostname survives a simulated page reload (P1-15). [P1-15]
CT.define('tests/browser/persist-smoke.test', ['app/main', 'store/storage', 'store/schema', 'store/backup'], function (main, storage, schema, backup) {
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

      { name: 'importing a backup (Replace) restores its hostname even though the page saves on the way out', run: function (t) {
        wipe();
        var mounted = [];
        function mountTracked(opts) {
          var root = document.createElement('div');
          document.body.appendChild(root);
          var app = main.start(root, opts);
          var m = { root: root, app: app, sink: root.querySelector('.ct-input-sink') };
          mounted.push(m);
          return m;
        }
        function byText(root, sel, text) {
          return Array.prototype.slice.call(root.querySelectorAll(sel)).filter(function (b) { return b.textContent === text; })[0];
        }
        try {
          var a = mountTracked();
          press(a.sink, 'Enter');
          line(a.sink, 'enable');
          line(a.sink, 'configure terminal');
          line(a.sink, 'hostname Beta');
          window.dispatchEvent(new Event('pagehide'));
          var s = storage.create();
          var saved = schema.unwrap(s.get(schema.KEYS.labSandbox)).data;
          var file = backup.exportObject({ settings: schema.defaultSettings(), labs: { sandbox: saved },
            progress: { challenges: {} }, history: { attempts: [] } }, { appVersion: 't', installId: 'x', now: 0 });
          a.app.dispose();
          wipe();

          var reloads = 0;
          var b = mountTracked({ reload: function () { reloads++; } });
          press(b.sink, 'Enter');
          line(b.sink, 'enable');
          line(b.sink, 'configure terminal');
          line(b.sink, 'hostname Gamma');
          byText(b.root, '.ct-btn', 'Backup · never').click();
          b.root.querySelector('.ct-modal textarea[placeholder]').value = JSON.stringify(file);
          byText(b.root, '.ct-modal .ct-btn', 'Preview import').click();
          var replace = b.root.querySelectorAll('.ct-preview input[type=radio]')[1];
          replace.checked = true;
          replace.dispatchEvent(new Event('change'));
          byText(b.root, '.ct-preview .ct-btn', 'Apply import').click();
          t.equal(reloads, 1, 'the page asks to reload');
          window.dispatchEvent(new Event('pagehide'));
          b.app.dispose();

          var c = mountTracked();
          press(c.sink, 'Enter');
          t.ok(c.root.textContent.indexOf('Beta>') !== -1, 'the imported hostname is in the prompt');
          t.ok(c.root.textContent.indexOf('Gamma') === -1, 'the replaced hostname is gone');
        } finally {
          mounted.forEach(function (m) { m.app.dispose(); if (m.root.parentNode) document.body.removeChild(m.root); });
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
