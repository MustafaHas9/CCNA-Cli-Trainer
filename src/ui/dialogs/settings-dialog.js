// src/ui/dialogs/settings-dialog.js — modal for the user-facing settings (ARCH §7.2). [P1-15]
CT.define('ui/dialogs/settings-dialog', ['ui/dom', 'ui/appearance'], function (dom, appearance) {
  'use strict';

  var FIELDS = [
    { key: 'terminalTheme', label: 'Terminal theme', type: 'select', section: 'Appearance' },
    { key: 'terminalFontSize', label: 'Terminal text size', type: 'select' },
    { key: 'canvasBackground', label: 'Diagram background', type: 'select' },
    { key: 'iconColor', label: 'Device icon colour', type: 'select' },
    { key: 'showPortLabels', label: 'Show port names on the diagram', type: 'checkbox' },
    { key: 'showLinkLights', label: 'Show link lights on the diagram', type: 'checkbox' },
    { key: 'varyLabs', label: 'New addresses, VLANs and ports each time a lab is started', type: 'checkbox', section: 'Labs' },
    { key: 'realisticDelays', label: 'Realistic delays (e.g. DNS "Translating..." waits)', type: 'checkbox', section: 'Behaviour' },
    { key: 'honorExecTimeout', label: 'Honor exec-timeout (log out after idle time)', type: 'checkbox' },
    { key: 'confirmBeforeClose', label: 'Ask before closing the tab (Ctrl+W cannot be intercepted)', type: 'checkbox' },
    { key: 'courseDay', label: 'Show challenges up to course day (the Exam always uses every quiz)', type: 'number' },
    { key: 'backupReminderDays', label: 'Remind me to back up after (days)', type: 'number' }
  ];

  // deps: { settings, onSave(newSettings), onPreview(settings) }. host: element the modal is appended to.
  function open(host, deps) {
    var overlay = dom.h('div', { className: 'ct-modal-overlay' });
    var box = dom.h('div', { className: 'ct-modal', role: 'dialog', 'aria-label': 'Settings' });
    box.appendChild(dom.h('h2', { className: 'ct-modal-title' }, 'Settings'));

    var inputs = {};
    FIELDS.forEach(function (f) {
      if (f.section) box.appendChild(dom.h('h3', { className: 'ct-modal-sub' }, f.section));
      var row = dom.h('label', { className: 'ct-field' });
      var input;
      if (f.type === 'select') {
        input = dom.h('select', null);
        appearance.CHOICES[f.key].forEach(function (c) { input.appendChild(dom.h('option', { value: c[0] }, c[1])); });
        input.value = deps.settings[f.key];
      } else {
        input = dom.h('input', { type: f.type });
        if (f.type === 'checkbox') input.checked = !!deps.settings[f.key];
        else { input.min = '0'; input.value = String(deps.settings[f.key]); }
      }
      inputs[f.key] = input;
      // A select reads "Label [choice]"; a box or number reads "[control] Label".
      var text = dom.h('span', null, f.label);
      row.appendChild(f.type === 'select' ? text : input);
      row.appendChild(f.type === 'select' ? input : text);
      box.appendChild(row);
      input.addEventListener('change', function () { if (deps.onPreview) deps.onPreview(read()); });
    });

    function read() {
      var next = Object.assign({}, deps.settings);
      FIELDS.forEach(function (f) {
        if (f.type === 'checkbox') next[f.key] = inputs[f.key].checked;
        else if (f.type === 'select') next[f.key] = inputs[f.key].value;
        else {
          var n = parseInt(inputs[f.key].value, 10);
          next[f.key] = isNaN(n) || n < 0 ? deps.settings[f.key] : n;
        }
      });
      return next;
    }

    var buttons = dom.h('div', { className: 'ct-modal-buttons' });
    var save = dom.h('button', { className: 'ct-btn', type: 'button' }, 'Save');
    var cancel = dom.h('button', { className: 'ct-btn', type: 'button', 'data-dismiss': '' }, 'Cancel');
    buttons.appendChild(save);
    buttons.appendChild(cancel);
    box.appendChild(buttons);
    overlay.appendChild(box);
    host.appendChild(overlay);
    box.querySelector('select').focus();

    function close() { host.removeChild(overlay); }
    cancel.addEventListener('click', function () {
      if (deps.onPreview) deps.onPreview(deps.settings);
      close();
    });
    save.addEventListener('click', function () {
      deps.onSave(read());
      close();
    });

    return { close: close };
  }

  return { open: open };
});
