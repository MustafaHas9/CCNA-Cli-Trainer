// src/ui/canvas/topology-view.js — SVG picture of the lab: devices, cables, port labels and link lights. [P2-06]
CT.define('ui/canvas/topology-view', ['ui/dom', 'ui/canvas/icons'], function (dom, icons) {
  'use strict';

  var WIDTH = 740;
  var HEIGHT = 360;
  var LABEL_PULL = 56; // how far from a device centre a port label sits along its cable

  // snapshot: { devices: [{ id, label, kind, x, y }],
  //             links: [{ id, a: { device, port, light }, b: { ... } }] }   light: 'up' | 'down' | 'admin'
  function create(host, handlers) {
    var svg = icons.el('svg', { viewBox: '0 0 ' + WIDTH + ' ' + HEIGHT, class: 'ct-topology', role: 'img', 'aria-label': 'Network topology' });
    host.appendChild(svg);
    var activeId = null;

    function pointOf(snapshot, id) {
      var found = { x: 0, y: 0 };
      snapshot.devices.forEach(function (d) { if (d.id === id) found = d; });
      return found;
    }

    function drawLink(snapshot, link) {
      var a = pointOf(snapshot, link.a.device);
      var b = pointOf(snapshot, link.b.device);
      var g = icons.el('g', { class: 'ct-link-group', 'data-id': link.id });
      g.appendChild(icons.el('line', { class: 'ct-link', x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
      [[link.a, a, b], [link.b, b, a]].forEach(function (end) {
        var from = end[1];
        var to = end[2];
        var dx = to.x - from.x;
        var dy = to.y - from.y;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var px = from.x + dx / len * LABEL_PULL;
        var py = from.y + dy / len * LABEL_PULL;
        g.appendChild(icons.el('circle', { class: 'ct-light ct-light-' + end[0].light, cx: px, cy: py, r: 5 }));
        g.appendChild(icons.el('text', { class: 'ct-port-label', x: px, y: py - 10, 'text-anchor': 'middle' }, end[0].port));
      });
      return g;
    }

    function drawDevice(device) {
      var g = icons.el('g', {
        class: 'ct-device' + (device.id === activeId ? ' ct-device-active' : ''),
        'data-id': device.id, transform: 'translate(' + device.x + ' ' + device.y + ')', tabindex: '0'
      });
      g.appendChild(icons.create(device.kind));
      g.appendChild(icons.el('text', { class: 'ct-device-label', x: 0, y: 38, 'text-anchor': 'middle' }, device.label));
      g.addEventListener('click', function () { if (handlers && handlers.onSelect) handlers.onSelect(device.id); });
      return g;
    }

    function render(snapshot) {
      dom.clear(svg);
      snapshot.links.forEach(function (l) { svg.appendChild(drawLink(snapshot, l)); });
      snapshot.devices.forEach(function (d) { svg.appendChild(drawDevice(d)); });
    }

    return { render: render, setActive: function (id) { activeId = id; } };
  }

  return { create: create };
});
