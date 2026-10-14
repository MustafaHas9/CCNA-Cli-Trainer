// src/ui/dom.js — tiny DOM helpers (element creation, child clearing). [preview-ui]
CT.define('ui/dom', [], function () {
  'use strict';

  function h(tag, attrs, text) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') el.className = attrs[k];
        else el.setAttribute(k, attrs[k]);
      });
    }
    if (text != null) el.textContent = text;
    return el;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  return { h: h, clear: clear };
});
