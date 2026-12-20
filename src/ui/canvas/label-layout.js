// src/ui/canvas/label-layout.js — decides where topology text goes so it does not sit on cables, icons or other text.
CT.define('ui/canvas/label-layout', [], function () {
  'use strict';

  // Character width and line height for each kind of text, matching canvas.css and zlabs.css (slightly generous).
  var NAME = { ch: 10, h: 20 };
  var CAPTION = { ch: 8, h: 17 };
  var PORT = { ch: 8.4, h: 17 };
  var ZONE = { ch: 8.4, h: 18 };
  var PILL = { ch: 8, h: 24, pad: 22 };
  // Space inside a coloured area: least half-width, side padding, room above a device centre and under the title.
  var AREA = { half: 66, pad: 14, above: 42, foot: 12 };
  var PILL_MAX_HEIGHT = 44; // a "zone" this flat holds no device: it is an address note, drawn as a pill

  function box(cx, cy, w, h) { return { x: cx - w / 2, y: cy - h / 2, w: w, h: h }; }
  function overlap(a, b) {
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function union(a, b) {
    var x = Math.min(a.x, b.x);
    var y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function crosses(r, seg) {
    for (var i = 0; i <= 120; i++) {
      var x = seg.a.x + (seg.b.x - seg.a.x) * i / 120;
      var y = seg.a.y + (seg.b.y - seg.a.y) * i / 120;
      if (x > r.x - 2 && x < r.x + r.w + 2 && y > r.y - 1 && y < r.y + r.h + 1) return true;
    }
    return false;
  }

  // The first candidate that touches nothing; failing that, the one that touches least.
  function choose(candidates, obstacles, segments) {
    var best = null;
    var bestScore = Infinity;
    for (var i = 0; i < candidates.length; i++) {
      var score = 0;
      obstacles.forEach(function (o) { score += overlap(candidates[i], o) * 2; });
      segments.forEach(function (s) { if (crosses(candidates[i], s)) score += 300; });
      if (score === 0) return candidates[i];
      if (score < bestScore) { best = candidates[i]; bestScore = score; }
    }
    return best;
  }

  function cables(snapshot, gap) {
    var at = {};
    snapshot.devices.forEach(function (d) { at[d.id] = d; });
    function pair(l) { return [l.a.device, l.b.device].sort().join('|'); }
    return snapshot.links.map(function (link) {
      var a = at[link.a.device];
      var b = at[link.b.device];
      // Cables between the same two devices are spread apart so both stay visible.
      var twins = snapshot.links.filter(function (other) { return pair(other) === pair(link); });
      var shift = (twins.indexOf(link) - (twins.length - 1) / 2) * gap;
      var across = Math.abs(a.x - b.x) < Math.abs(a.y - b.y) ? { x: shift, y: 0 } : { x: 0, y: shift };
      return { id: link.id, from: link, out: across, a: { x: a.x + across.x, y: a.y + across.y }, b: { x: b.x + across.x, y: b.y + across.y } };
    });
  }

  // Name (and address caption) as one block: below the icon if clear, else above, else beside it.
  function deviceLabels(d, obstacles, segments) {
    var w = Math.max(d.label.length * NAME.ch, (d.caption || '').length * CAPTION.ch) + 4;
    var h = NAME.h + (d.caption ? CAPTION.h : 0);
    var side = 40 + w / 2;
    var spots = [[0, 27 + h / 2], [0, -27 - h / 2], [side, 0], [-side, 0], [side, -22], [-side, -22], [side, 22], [-side, 22],
      [w / 2 + 14, 27 + h / 2], [-w / 2 - 14, 27 + h / 2], [w / 2 + 14, -27 - h / 2], [-w / 2 - 14, -27 - h / 2]];
    var block = choose(spots.map(function (s) { return box(d.x + s[0], d.y + s[1], w, h); }), obstacles, segments);
    return {
      block: block,
      name: { x: block.x, y: block.y, w: block.w, h: NAME.h },
      caption: d.caption ? { x: block.x, y: block.y + NAME.h, w: block.w, h: CAPTION.h } : null
    };
  }

  // Where one end of a cable gets its light and port name.
  // `outward` points away from a twin cable, so each of a parallel pair is labelled on its own outer side.
  function cableEnd(end, from, to, pulls, obstacles, segments, outward) {
    var dx = to.x - from.x;
    var dy = to.y - from.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    function along(d) { return { x: from.x + dx / len * d, y: from.y + dy / len * d }; }
    var usable = pulls.filter(function (p) { return p < len * 0.46; });
    if (!usable.length) usable = [len * 0.4];
    var lights = usable.map(function (p) { var q = along(p); return box(q.x, q.y, 14, 14); });
    var lightBox = choose(lights, obstacles, []);
    var light = { x: lightBox.x + 7, y: lightBox.y + 7 };
    obstacles.push(lightBox);
    var out = { light: end.light, port: end.port, at: light, box: null };
    if (!end.port) return out;
    var w = end.port.length * PORT.ch + 2;
    var candidates = [];
    var inner = [];
    [0].concat(usable).forEach(function (p) {
      var q = p ? along(p) : light;
      var side = w / 2 + 10;
      [[side, 0], [-side, 0], [0, -17], [0, 17], [10, -17], [-10, -17], [10, 17], [-10, 17], [side, -12], [-side, -12], [side, 12], [-side, 12]].forEach(function (s) {
        (s[0] * outward.x + s[1] * outward.y < 0 ? inner : candidates).push(box(q.x + s[0], q.y + s[1], w, PORT.h));
      });
    });
    out.box = choose(candidates.concat(inner), obstacles, segments);
    obstacles.push(out.box);
    return out;
  }

  // opts: { pulls: [distance], gap } -> { links, devices: { id: labels }, zones, pills, bounds }
  function plan(snapshot, opts) {
    var links = cables(snapshot, opts.gap);
    var icons = snapshot.devices.map(function (d) { return box(d.x, d.y, 70, 48); });
    var obstacles = icons.slice();
    var devices = {};
    snapshot.devices.forEach(function (d) {
      devices[d.id] = deviceLabels(d, obstacles, links);
      obstacles.push(devices[d.id].block);
    });

    var areas = (snapshot.zones || []).filter(function (z) { return z.h > PILL_MAX_HEIGHT; });
    var notes = (snapshot.zones || []).filter(function (z) { return z.h <= PILL_MAX_HEIGHT; });

    var planned = links.map(function (l) {
      return {
        id: l.id, a: l.a, b: l.b,
        ends: [cableEnd(l.from.a, l.a, l.b, opts.pulls, obstacles, links, l.out), cableEnd(l.from.b, l.b, l.a, opts.pulls, obstacles, links, l.out)]
      };
    });

    // A coloured area is drawn around its devices: centred on them, with its title centred underneath their labels.
    // Areas holding one device all get the same width, so a row of them lines up.
    var members = areas.map(function (z) {
      return snapshot.devices.filter(function (d) { return d.x >= z.x && d.x <= z.x + z.w && d.y >= z.y && d.y <= z.y + z.h; });
    });
    function halfWidth(z, list) {
      var widest = list.reduce(function (most, d) { return Math.max(most, devices[d.id].block.w); }, z.label.length * ZONE.ch + 4);
      return Math.max(widest / 2 + AREA.pad, AREA.half);
    }
    var single = areas.reduce(function (most, z, i) { return members[i].length === 1 ? Math.max(most, halfWidth(z, members[i])) : most; }, 0);
    var zones = areas.map(function (z, i) {
      var list = members[i];
      var w = z.label.length * ZONE.ch + 4;
      var area = { x: z.x, y: z.y, w: z.w, h: z.h };
      if (list.length) {
        var xs = list.map(function (d) { return d.x; });
        var mid = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
        var half = list.length === 1 ? single : (Math.max.apply(null, xs) - Math.min.apply(null, xs)) / 2 + halfWidth(z, list);
        var top = Math.min.apply(null, list.map(function (d) { return d.y; })) - AREA.above;
        var bottom = Math.max.apply(null, list.map(function (d) { var b = devices[d.id].block; return Math.max(d.y + 24, b.y + b.h); }));
        area = { x: mid - half, y: top, w: half * 2, h: bottom + ZONE.h + AREA.foot - top };
      }
      var title = box(area.x + area.w / 2, area.y + area.h - AREA.foot / 2 - ZONE.h / 2, w, ZONE.h);
      obstacles.push(title);
      return { box: area, title: title, color: z.color, label: z.label };
    });

    var pills = notes.map(function (z) {
      var w = z.label.length * PILL.ch + PILL.pad;
      var cx = z.x + z.w / 2;
      var cy = z.y + z.h / 2;
      var candidates = [];
      [0, -28, 28, -56, 56, -84, 84].forEach(function (dy) {
        [0, -60, 60, -130, 130].forEach(function (dx) { candidates.push(box(cx + dx, cy + dy, w, PILL.h)); });
      });
      var spot = choose(candidates, obstacles.concat(zones.map(function (a) { return a.box; })), links);
      obstacles.push(spot);
      return { box: spot, color: z.color, label: z.label };
    });

    var all = obstacles.concat(zones.map(function (z) { return z.box; }));
    var bounds = all.reduce(union, all[0] || box(0, 0, 0, 0));
    return { links: planned, devices: devices, zones: zones, pills: pills, bounds: bounds };
  }

  return { plan: plan };
});
