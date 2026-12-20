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

  // Icons fit 64 x 44 boxes centred on (0,0); the caller translates the group. The halo marks hover and selection.
  function halo() { return el('rect', { x: -38, y: -26, width: 76, height: 52, rx: 8, class: 'ct-icon-halo' }); }

  // Router: a squat blue cylinder with two arrows in and two out on its top face.
  function router() {
    var g = el('g', { class: 'ct-icon ct-icon-router' });
    g.appendChild(halo());
    g.appendChild(el('path', { d: 'M-30 -7 V8 A30 13 0 0 0 30 8 V-7', class: 'ct-icon-body' }));
    g.appendChild(el('ellipse', { cx: 0, cy: -7, rx: 30, ry: 13, class: 'ct-icon-top' }));
    g.appendChild(el('path', {
      d: 'M-22 -7 H-7 M-12 -10 L-7 -7 L-12 -4 M22 -7 H7 M12 -10 L7 -7 L12 -4 ' +
        'M0 -10 V-17 M-4 -14 L0 -17 L4 -14 M0 -4 V3 M-4 0 L0 3 L4 0',
      class: 'ct-icon-mark', fill: 'none'
    }));
    return g;
  }

  // Switch: a flat blue box with arrows running both ways.
  function switchIcon() {
    var g = el('g', { class: 'ct-icon ct-icon-switch' });
    g.appendChild(halo());
    g.appendChild(el('path', { d: 'M-32 -7 L-20 -19 H32 L20 -7 Z', class: 'ct-icon-top' }));
    g.appendChild(el('path', { d: 'M20 -7 L32 -19 V6 L20 18 Z', class: 'ct-icon-body' }));
    g.appendChild(el('rect', { x: -32, y: -7, width: 52, height: 25, class: 'ct-icon-body' }));
    g.appendChild(el('path', {
      d: 'M-22 0 H9 M4 -3 L9 0 L4 3 M9 10 H-22 M-17 7 L-22 10 L-17 13',
      class: 'ct-icon-mark', fill: 'none'
    }));
    return g;
  }

  // Layer 3 switch: the switch box with routing arrows in all four directions.
  function l3SwitchIcon() {
    var g = el('g', { class: 'ct-icon ct-icon-l3switch' });
    g.appendChild(halo());
    g.appendChild(el('path', { d: 'M-24 -13 L-16 -21 H28 L20 -13 Z', class: 'ct-icon-top' }));
    g.appendChild(el('path', { d: 'M20 -13 L28 -21 V14 L20 22 Z', class: 'ct-icon-body' }));
    g.appendChild(el('rect', { x: -24, y: -13, width: 44, height: 35, class: 'ct-icon-body' }));
    g.appendChild(el('path', {
      d: 'M-2 4 H-18 M-13 0 L-18 4 L-13 8 M-2 4 H14 M9 0 L14 4 L9 8 M-2 4 V-9 M-6 -4 L-2 -9 L2 -4 M-2 4 V18 M-6 13 L-2 18 L2 13',
      class: 'ct-icon-mark', fill: 'none'
    }));
    return g;
  }

  // PC: a monitor on a stand.
  function pcIcon() {
    var g = el('g', { class: 'ct-icon ct-icon-pc' });
    g.appendChild(halo());
    g.appendChild(el('rect', { x: -22, y: -21, width: 44, height: 30, rx: 3, class: 'ct-icon-body' }));
    g.appendChild(el('rect', { x: -17, y: -16, width: 34, height: 20, class: 'ct-icon-top' }));
    g.appendChild(el('path', { d: 'M-6 9 H6 L9 17 H-9 Z', class: 'ct-icon-body' }));
    g.appendChild(el('rect', { x: -20, y: 17, width: 40, height: 5, rx: 1, class: 'ct-icon-body' }));
    return g;
  }

  function create(kind) {
    if (kind === 'switch') return switchIcon();
    if (kind === 'l3switch') return l3SwitchIcon();
    return kind === 'pc' ? pcIcon() : router();
  }

  return { el: el, create: create };
});
