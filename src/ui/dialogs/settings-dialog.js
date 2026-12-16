// src/ui/dialogs/settings-dialog.js — modal for the user-facing settings (ARCH §7.2). [P1-15]
CT.define('ui/dialogs/settings-dialog', ['ui/dom'], function (dom) {
  'use strict';

  var FIELDS = [
    { key: 'realisticDelays', label: 'Realistic delays (e.g. DNS "Translating..." waits)', type: 'checkbox' },
    { key: 'honorExecTimeout', label: 'Honor exec-timeout (log out after idle time)', type: 'checkbox' },
    { key: 'confirmBeforeClose', label: 'Ask before closing the tab (Ctrl+W cannot be intercepted)', type: 'checkbox' },
    { key: 'courseDay', label: 'Show challenges up to course day', type: 'number' },
    { key: 'backupReminderDays', label: 'Remind me to back up after (days)', type: 'number' }
  ];

  // deps: { settings, onSave(newSettings) }. host: element the modal is appended to.
  function open(host, deps) {
    var overlay = dom.h('div', { className: 'ct-modal-overlay' });
    var box = dom.h('div', { className: 'ct-modal', role: 'dialog', 'aria-label': 'Settings' });
    box.appendChild(dom.h('h2', { className: 'ct-modal-title' }, 'Settings'));

    var inputs = {};
    FIELDS.forEach(function (f) {
      var row = dom.h('label', { className: 'ct-field' });
      var input = dom.h('input', { type: f.type });
      if (f.type === 'checkbox') input.checked = !!deps.settings[f.key];
      else { input.min = '0'; input.value = String(deps.settings[f.key]); }
      inputs[f.key] = input;
      row.appendChild(input);
      row.appendChild(dom.h('span', null, f.label));
      box.appendChild(row);
    });

    var buttons = dom.h('div', { className: 'ct-modal-buttons' });
    var save = dom.h('button', { className: 'ct-btn', type: 'button' }, 'Save');
    var cancel = dom.h('button', { className: 'ct-btn', type: 'button', 'data-dismiss': '' }, 'Cancel');
    buttons.appendChild(save);
    buttons.appendChild(cancel);
    box.appendChild(buttons);
    overlay.appendChild(box);
    host.appendChild(overlay);
    box.querySelector('input').focus();

    function close() { host.removeChild(overlay); }
    cancel.addEventListener('click', close);
    save.addEventListener('click', function () {
      var next = Object.assign({}, deps.settings);
      FIELDS.forEach(function (f) {
        if (f.type === 'checkbox') next[f.key] = inputs[f.key].checked;
        else {
          var n = parseInt(inputs[f.key].value, 10);
          next[f.key] = isNaN(n) || n < 0 ? deps.settings[f.key] : n;
        }
      });
      deps.onSave(next);
      close();
    });

    return { close: close };
  }

  return { open: open };
});
