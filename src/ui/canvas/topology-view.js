// src/ui/canvas/topology-view.js — SVG picture of the lab: devices, cables, port labels and link lights. [P2-06]
CT.define('ui/canvas/topology-view', ['ui/dom', 'ui/canvas/icons'], function (dom, icons) {
  'use strict';

  var PAD = { left: 110, right: 110, top: 60, bottom: 75 }; // room for port labels above and the hostname below
  var LABEL_PULL = 56; // how far from a device centre a port label sits along its cable
  var PARALLEL_GAP = 28;

  // snapshot: { devices: [{ id, label, kind, x, y }],
  //             links: [{ id, a: { device, port, light }, b: { ... } }] }   light: 'up' | 'down' | 'admin'
  function create(host, handlers) {
    var svg = icons.el('svg', { class: 'ct-topology', role: 'img', 'aria-label': 'Network topology' });
    host.appendChild(svg);
    var activeId = null;

    function pointOf(snapshot, id) {
      var found = { x: 0, y: 0 };
      snapshot.devices.forEach(function (d) { if (d.id === id) found = d; });
      return found;
    }

    function pair(link) { return [link.a.device, link.b.device].sort().join('|'); }

    function drawLink(snapshot, link) {
      var a = pointOf(snapshot, link.a.device);
      var b = pointOf(snapshot, link.b.device);
      var g = icons.el('g', { class: 'ct-link-group', 'data-id': link.id });
      // Cables between the same two devices are spread apart so both stay visible.
      var twins = snapshot.links.filter(function (other) {
        return pair(other) === pair(link);
      });
      var shift = (twins.indexOf(link) - (twins.length - 1) / 2) * PARALLEL_GAP;
      var across = a.x === b.x ? { x: shift, y: 0 } : { x: 0, y: shift };
      a = { x: a.x + across.x, y: a.y + across.y };
      b = { x: b.x + across.x, y: b.y + across.y };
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
      g.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (handlers && handlers.onSelect) handlers.onSelect(device.id);
      });
      return g;
    }

    // Frame the devices with some margin so the picture fills the panel whatever the layout coordinates are.
    function frame(snapshot) {
      var xs = snapshot.devices.map(function (d) { return d.x; });
      var ys = snapshot.devices.map(function (d) { return d.y; });
      var x0 = Math.min.apply(null, xs) - PAD.left;
      var y0 = Math.min.apply(null, ys) - PAD.top;
      var w = Math.max(Math.max.apply(null, xs) + PAD.right - x0, 300);
      var h = Math.max.apply(null, ys) + PAD.bottom - y0;
      svg.setAttribute('viewBox', x0 + ' ' + y0 + ' ' + w + ' ' + h);
    }

    function render(snapshot) {
      dom.clear(svg);
      frame(snapshot);
      snapshot.links.forEach(function (l) { svg.appendChild(drawLink(snapshot, l)); });
      snapshot.devices.forEach(function (d) { svg.appendChild(drawDevice(d)); });
    }

    return { render: render, setActive: function (id) { activeId = id; } };
  }

  return { create: create };
});
