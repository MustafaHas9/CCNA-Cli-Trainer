// src/ui/canvas/icons.js — inline SVG helpers and the router/switch icons for the topology view. [P2-06]
CT.define('ui/canvas/icons', [], function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  // Create an SVG element. Text goes in as textContent, never markup.
  function el(tag, attrs, text) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text != null) node.textContent = text;
    return node;
  }

  // 64 x 40 boxes centred on (0,0); the caller translates the group.
  function router() {
    var g = el('g', { class: 'ct-icon ct-icon-router' });
    g.appendChild(el('rect', { x: -32, y: -20, width: 64, height: 40, rx: 8, class: 'ct-icon-body' }));
    g.appendChild(el('path', { d: 'M-18 0 H18 M-8 -9 L-18 0 L-8 9 M8 -9 L18 0 L8 9', class: 'ct-icon-mark', fill: 'none' }));
    return g;
  }

  function switchIcon() {
    var g = el('g', { class: 'ct-icon ct-icon-switch' });
    g.appendChild(el('rect', { x: -32, y: -20, width: 64, height: 40, rx: 4, class: 'ct-icon-body' }));
    g.appendChild(el('path', { d: 'M-20 -7 H18 M10 -13 L18 -7 L10 -1 M20 7 H-18 M-10 1 L-18 7 L-10 13', class: 'ct-icon-mark', fill: 'none' }));
    return g;
  }

  function create(kind) { return kind === 'switch' ? switchIcon() : router(); }

  return { el: el, create: create };
});
