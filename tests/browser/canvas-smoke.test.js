// tests/browser/canvas-smoke.test.js — the topology picture, its link lights and the device tabs (P2-06). [P2-06]
CT.define('tests/browser/canvas-smoke.test', ['app/main', 'store/storage'], function (main, storage) {
  'use strict';

  function press(sink, key) { sink.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true })); }
  function line(sink, text) { text.split('').forEach(function (ch) { press(sink, ch); }); press(sink, 'Enter'); }

  function wipe() {
    var s = storage.create();
    s.keys().filter(function (k) { return k.indexOf('ccnaTrainer:') === 0; }).forEach(function (k) { s.remove(k); });
  }

  function withApp(fn, opts) {
    wipe();
    var root = document.createElement('div');
    document.body.appendChild(root);
    var app = main.start(root, opts);
    try { fn(root); } finally {
      app.dispose();
      document.body.removeChild(root);
      wipe();
    }
  }

  function lights(root) {
    return Array.prototype.slice.call(root.querySelectorAll('.ct-light')).map(function (c) { return c.getAttribute('class'); });
  }

  return {
    suite: 'canvas-smoke',
    env: 'browser',
    cases: [
      { name: 'the picture shows 5 devices and 6 cables with port labels and a light at each end', run: function (t) {
        withApp(function (root) {
          t.equal(root.querySelectorAll('.ct-device').length, 5);
          t.equal(root.querySelectorAll('line.ct-link').length, 6);
          var labels = Array.prototype.slice.call(root.querySelectorAll('.ct-port-label')).map(function (n) { return n.textContent; });
          t.deepEqual(labels.sort(), ['Fa0/1', 'Gi0/0', 'Gi0/0', 'Gi0/0', 'Gi0/1', 'Gi0/1', 'Gi0/1', 'Gi0/1', 'Gi0/1', 'Gi0/2', 'Gi0/2', 'Gi0/2']);
          t.equal(root.querySelectorAll('.ct-light').length, 12);
        });
      } },

      { name: 'the lights follow the derived state: grey and red, then green after "no shutdown"', run: function (t) {
        withApp(function (root) {
          t.ok(lights(root).some(function (c) { return c.indexOf('ct-light-admin') !== -1; }), 'R1 end is admin down');
          t.ok(lights(root).some(function (c) { return c.indexOf('ct-light-down') !== -1; }), 'SW1 end is down');

          var sink = root.querySelector('.ct-input-sink');
          press(sink, 'Enter');
          line(sink, 'enable');
          line(sink, 'configure terminal');
          line(sink, 'interface g0/0');
          line(sink, 'no shutdown');
          t.deepEqual(lights(root).map(function (c) { return c.replace('ct-light ', ''); }), ['ct-light-up', 'ct-light-up', 'ct-light-admin', 'ct-light-admin', 'ct-light-up', 'ct-light-up', 'ct-light-up', 'ct-light-up', 'ct-light-admin', 'ct-light-admin', 'ct-light-admin', 'ct-light-admin']); // the other cables are untouched
        });
      } },

      { name: 'the device label is the live hostname', run: function (t) {
        withApp(function (root) {
          var sink = root.querySelector('.ct-input-sink');
          press(sink, 'Enter');
          line(sink, 'enable');
          line(sink, 'configure terminal');
          line(sink, 'hostname Edge');
          var labels = Array.prototype.slice.call(root.querySelectorAll('.ct-device-label')).map(function (n) { return n.textContent; });
          t.ok(labels.indexOf('Edge') !== -1);
          t.ok(labels.indexOf('Switch (SW1)') !== -1);
        });
      } },

      { name: 'Reset device (factory) returns the console to the boot banner with default settings', run: function (t) {
        withApp(function (root) {
          var sink = root.querySelector('.ct-input-sink');
          press(sink, 'Enter');
          line(sink, 'enable');
          line(sink, 'configure terminal');
          line(sink, 'hostname Edge');
          var buttons = Array.prototype.slice.call(root.querySelectorAll('.ct-tab-controls .ct-btn'));
          buttons.filter(function (b) { return b.textContent === 'Reset device'; })[0].click();
          var radios = root.querySelectorAll('.ct-modal input[type=radio]');
          radios[1].checked = true;
          radios[1].dispatchEvent(new Event('change'));
          Array.prototype.slice.call(root.querySelectorAll('.ct-modal .ct-btn')).filter(function (b) { return b.textContent === 'Reset'; })[0].click();
          var screen = root.querySelector('.ct-pane:not([hidden]) .ct-screen');
          t.ok(/Press RETURN to get started!\s*$/.test(screen.textContent), 'back at the banner');
          press(sink, 'Enter');
          t.ok(/Router>\s*$/.test(screen.textContent), 'hostname is the default again');
        });
      } },

      { name: 'Reset lab asks for confirmation, wipes the saved lab and reloads', run: function (t) {
        var reloads = 0;
        withApp(function (root) {
          var buttons = Array.prototype.slice.call(root.querySelectorAll('.ct-tab-controls .ct-btn'));
          buttons.filter(function (b) { return b.textContent === 'Reset lab'; })[0].click();
          t.ok(root.querySelector('.ct-modal'), 'a confirmation dialog opened');
          t.equal(reloads, 0, 'nothing happens until confirmed');
          Array.prototype.slice.call(root.querySelectorAll('.ct-modal .ct-btn')).filter(function (b) { return b.textContent === 'Reset lab'; })[0].click();
          t.equal(reloads, 1);
        }, { reload: function () { reloads++; } });
      } },

      { name: 'clicking a device in the picture opens its terminal tab', run: function (t) {
        withApp(function (root) {
          var tabs = root.querySelectorAll('.ct-tab');
          t.equal(tabs.length, 5);
          t.ok(tabs[0].className.indexOf('ct-tab-active') !== -1, 'R1 tab starts active');
          var switchGroup = Array.prototype.slice.call(root.querySelectorAll('.ct-device')).filter(function (g) {
            return g.getAttribute('data-id') === 'dev-sw1';
          })[0];
          switchGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          tabs = root.querySelectorAll('.ct-tab');
          t.ok(tabs[1].className.indexOf('ct-tab-active') !== -1, 'SW1 tab is active');
          t.equal(root.querySelectorAll('.ct-pane:not([hidden])').length, 1, 'one terminal visible');
        });
      } }
    ]
  };
});
