// src/ui/dialogs/reset-dialog.js — confirmations for resetting one device or the whole lab. [P2-10]
CT.define('ui/dialogs/reset-dialog', ['ui/dom'], function (dom) {
  'use strict';

  function modal(host, title) {
    var overlay = dom.h('div', { className: 'ct-modal-overlay' });
    var box = dom.h('div', { className: 'ct-modal', role: 'dialog', 'aria-label': title });
    box.appendChild(dom.h('h2', { className: 'ct-modal-title' }, title));
    overlay.appendChild(box);
    host.appendChild(overlay);
    return { box: box, close: function () { if (overlay.parentNode) host.removeChild(overlay); } };
  }

  function buttons(box, confirmLabel, onConfirm, close) {
    var row = dom.h('div', { className: 'ct-modal-buttons' });
    var ok = dom.h('button', { className: 'ct-btn', type: 'button' }, confirmLabel);
    var cancel = dom.h('button', { className: 'ct-btn', type: 'button', 'data-dismiss': '' }, 'Cancel');
    ok.addEventListener('click', function () { close(); onConfirm(); });
    cancel.addEventListener('click', close);
    row.appendChild(ok);
    row.appendChild(cancel);
    box.appendChild(row);
  }

  // deps: { title (device name), onConfirm(factory:boolean) }
  function openDevice(host, deps) {
    var m = modal(host, 'Reset ' + deps.title);
    var factory = false;
    [['Reload (keep startup config)', false], ['Factory reset (erase startup config, then reload)', true]].forEach(function (opt, i) {
      var row = dom.h('label', { className: 'ct-field' });
      var radio = dom.h('input', { type: 'radio', name: 'ct-reset-mode' });
      if (i === 0) radio.checked = true;
      radio.addEventListener('change', function () { factory = opt[1]; });
      row.appendChild(radio);
      row.appendChild(dom.h('span', null, opt[0]));
      m.box.appendChild(row);
    });
    buttons(m.box, 'Reset', function () { deps.onConfirm(factory); }, m.close);
    m.box.querySelector('input').focus();
    return m;
  }

  // deps: { onConfirm() }
  function openLab(host, deps) {
    var m = modal(host, 'Reset lab');
    m.box.appendChild(dom.h('p', { className: 'ct-note' },
      'Every device goes back to its factory state, including saved startup configs. This cannot be undone.'));
    buttons(m.box, 'Reset lab', deps.onConfirm, m.close);
    m.box.querySelector('[data-dismiss]').focus(); // the safe choice for an action that cannot be undone
    return m;
  }

  return { openDevice: openDevice, openLab: openLab };
});
