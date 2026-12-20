// src/ui/canvas/topology-view.js — SVG picture of the lab: devices, cables, port labels and link lights. [P2-06]
CT.define('ui/canvas/topology-view', ['ui/dom', 'ui/canvas/icons', 'ui/canvas/label-layout'], function (dom, icons, layout) {
  'use strict';

  var PULLS = [56, 72, 44, 90, 110]; // how far from a device centre a link light may sit along its cable
  var PARALLEL_GAP = 30;
  var MIN_WIDTH = 760;
  var MIN_HEIGHT = 260;
  var MARGIN = 14;
  var MAX_SCALE = 2.1; // a tight diagram is never drawn more than this many times its own size
  // Link lights differ by shape as well as colour: up points up, down and shut-down point down.
  var LIGHT_TEXT = { up: 'Link up', down: 'Link down', admin: 'Administratively down' };

  // handlers: { onSelect(id), tight, onFit(width, height) }. A tight diagram is framed on its own content (no minimum frame),
  //           so it can fill its panel; onFit reports that frame so the panel can take a matching shape.
  // snapshot: { devices: [{ id, label, kind, x, y, caption? }], zones?: [{ x, y, w, h, color, label }],
  //             links: [{ id, a: { device, port, light }, b: { ... } }] }   light: 'up' | 'down' | 'admin'
  function create(host, handlers) {
    var svg = icons.el('svg', { class: 'ct-topology', role: 'img', 'aria-label': 'Network topology' });
    host.appendChild(svg);
    var activeId = null;
    var tight = !!(handlers && handlers.tight);
    if (tight) { host.classList.add('ct-canvas-tight'); svg.classList.add('ct-topology-tight'); }

    function drawLight(state, at) {
      var d = state === 'up' ? 'M0 -7 L7 5 L-7 5 Z' : 'M0 7 L7 -5 L-7 -5 Z';
      var light = icons.el('path', { class: 'ct-light ct-light-' + state, d: d, transform: 'translate(' + at.x + ' ' + at.y + ')' });
      light.appendChild(icons.el('title', {}, LIGHT_TEXT[state] || state));
      return light;
    }

    // A label drawn centred in the box the layout reserved for it.
    function text(cls, box, value, dx, dy) {
      return icons.el('text', { class: cls, x: box.x + box.w / 2 - (dx || 0), y: box.y + box.h * 0.76 - (dy || 0), 'text-anchor': 'middle' }, value);
    }

    function drawDevice(device, plan) {
      var g = icons.el('g', {
        class: 'ct-device' + (device.id === activeId ? ' ct-device-active' : ''),
        'data-id': device.id, transform: 'translate(' + device.x + ' ' + device.y + ')', tabindex: '0'
      });
      g.appendChild(icons.create(device.kind));
      g.appendChild(text('ct-device-label', plan.name, device.label, device.x, device.y));
      if (plan.caption) g.appendChild(text('ct-caption', plan.caption, device.caption, device.x, device.y));
      g.addEventListener('click', function () { if (handlers && handlers.onSelect) handlers.onSelect(device.id); });
      g.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (handlers && handlers.onSelect) handlers.onSelect(device.id);
      });
      return g;
    }

    function render(snapshot) {
      dom.clear(svg);
      var plan = layout.plan(snapshot, { pulls: PULLS, gap: PARALLEL_GAP });
      var b = plan.bounds;
      var x = b.x - MARGIN;
      var y = b.y - MARGIN;
      var w = b.w + MARGIN * 2;
      var h = b.h + MARGIN * 2;
      if (tight) {
        // Framed on its own content; the scale cap keeps a small lab from being blown up to fill the panel.
        svg.style.maxWidth = Math.round(w * MAX_SCALE) + 'px';
        svg.style.maxHeight = Math.round(h * MAX_SCALE) + 'px';
        if (handlers.onFit) handlers.onFit(w, h);
      } else {
        // A small lab is centred in a minimum frame rather than blown up to fill the panel.
        if (w < MIN_WIDTH) { x -= (MIN_WIDTH - w) / 2; w = MIN_WIDTH; }
        if (h < MIN_HEIGHT) { y -= (MIN_HEIGHT - h) / 2; h = MIN_HEIGHT; }
      }
      svg.setAttribute('viewBox', x + ' ' + y + ' ' + w + ' ' + h);

      plan.zones.forEach(function (z) {
        svg.appendChild(icons.el('rect', { class: 'ct-zone ct-zone-' + z.color, x: z.box.x, y: z.box.y, width: z.box.w, height: z.box.h, rx: 18 }));
      });
      plan.links.forEach(function (l) {
        var g = icons.el('g', { class: 'ct-link-group', 'data-id': l.id });
        g.appendChild(icons.el('line', { class: 'ct-link', x1: l.a.x, y1: l.a.y, x2: l.b.x, y2: l.b.y }));
        l.ends.forEach(function (end) { g.appendChild(drawLight(end.light, end.at)); });
        svg.appendChild(g);
      });
      snapshot.devices.forEach(function (d) { svg.appendChild(drawDevice(d, plan.devices[d.id])); });
      // Text goes on top of every cable.
      plan.zones.forEach(function (z) { svg.appendChild(text('ct-zone-label', z.title, z.label)); });
      plan.links.forEach(function (l) {
        l.ends.forEach(function (end) { if (end.box) svg.appendChild(text('ct-port-label', end.box, end.port)); });
      });
      plan.pills.forEach(function (p) {
        svg.appendChild(icons.el('rect', { class: 'ct-pill ct-zone-' + p.color, x: p.box.x, y: p.box.y, width: p.box.w, height: p.box.h, rx: p.box.h / 2 }));
        // Centred on the pill. The baseline sits a third of the text size below the middle, which centres capitals and
        // digits ("dominant-baseline: central" leaves this monospace font visibly low).
        svg.appendChild(icons.el('text', { class: 'ct-pill-label', x: p.box.x + p.box.w / 2, y: p.box.y + p.box.h / 2 + 4.3, 'text-anchor': 'middle' }, p.label));
      });
    }

    return { render: render, setActive: function (id) { activeId = id; } };
  }

  return { create: create };
});
