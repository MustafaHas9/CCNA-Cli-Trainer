// src/ui/banners.js — dismissible notice strips above the content area (info / warn / error). [P1-15]
CT.define('ui/banners', ['ui/dom'], function (dom) {
  'use strict';

  // host: the element banners are appended to. Showing an id that already exists replaces it.
  function create(host) {
    var byId = {};

    function hide(id) {
      if (!byId[id]) return;
      host.removeChild(byId[id]);
      delete byId[id];
    }

    // spec: { level:'info'|'warn'|'error', text, actions?:[{label, onClick}], dismissible? (default true) }
    function show(id, spec) {
      hide(id);
      var el = dom.h('div', { className: 'ct-banner ct-banner-' + (spec.level || 'info'), role: 'status' });
      el.appendChild(dom.h('span', { className: 'ct-banner-text' }, spec.text));
      (spec.actions || []).forEach(function (a) {
        var b = dom.h('button', { className: 'ct-btn ct-banner-action', type: 'button' }, a.label);
        b.addEventListener('click', a.onClick);
        el.appendChild(b);
      });
      if (spec.dismissible !== false) {
        var x = dom.h('button', { className: 'ct-banner-close', type: 'button', 'aria-label': 'Dismiss' }, '×');
        x.addEventListener('click', function () { hide(id); });
        el.appendChild(x);
      }
      host.appendChild(el);
      byId[id] = el;
    }

    return { show: show, hide: hide };
  }

  return { create: create };
});
