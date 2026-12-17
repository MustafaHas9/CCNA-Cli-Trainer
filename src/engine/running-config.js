// src/engine/running-config.js — renders a device's running-config tree from its profile template
// plus the render hooks declared by command specs. [P1-10]
CT.define('engine/running-config', ['model/config'], function (modelConfig) {
  'use strict';

  function hooksFor(specs, section) {
    return specs
      .filter(function (s) { return s.render && s.render.section === section; })
      .sort(function (a, b) { return a.render.order - b.render.order; });
  }

  // A flat (non-repeating) placeholder: concatenate every hook's lines for that section, in order.
  function flatSection(specs, section, tree) {
    var out = [];
    hooksFor(specs, section).forEach(function (spec) {
      (spec.render.lines(tree) || []).forEach(function (l) { out.push(l); });
    });
    return out;
  }

  // "interface <Name>" blocks in profile order, each followed by "!" (ARCH §6.14).
  function interfaceBlock(specs, profile, tree) {
    var hooks = hooksFor(specs, 'interface');
    var out = [];
    var names = modelConfig.interfaceNames(profile, tree);
    var early = function (n) { return modelConfig.isDynamic(n) && !modelConfig.isSvi(n); }; // loopbacks and port-channels first; SVIs keep their place after the ports
    names.filter(early).concat(names.filter(function (n) { return !early(n); })).forEach(function (name) {
      out.push('interface ' + name);
      var ifc = tree.interfaces[name];
      hooks.forEach(function (spec) {
        (spec.render.lines(ifc, name, profile) || []).forEach(function (l) { out.push(l); });
      });
      out.push('!');
    });
    return out;
  }

  function lineType(key) { return key.split(' ')[0]; }

  // "line <x>" blocks in profile order. A "!" goes between blocks of different line types, none
  // between two blocks of the same type, and none after the last block (ARCH §6.14).
  function lineBlockLines(specs, profile, tree) {
    var hooks = hooksFor(specs, 'line');
    var blocks = profile.lineBlocks || [];
    var out = [];
    blocks.forEach(function (key, i) {
      if (i > 0 && lineType(blocks[i - 1]) !== lineType(key)) out.push('!');
      out.push('line ' + key);
      var lineNode = tree.lines[key];
      hooks.forEach(function (spec) {
        (spec.render.lines(lineNode, key) || []).forEach(function (l) { out.push(l); });
      });
    });
    return out;
  }

  var PLACEHOLDER_RE = /^\{\{([a-z0-9-]+)\}\}$/;

  // The body: every literal template line verbatim, every placeholder expanded (or removed if empty).
  function renderBody(profile, tree, specs) {
    var body = [];
    profile.runningTemplate.forEach(function (line) {
      var m = PLACEHOLDER_RE.exec(line);
      if (!m) { body.push(line); return; }
      var name = m[1];
      var expanded;
      if (name === 'interfaces') expanded = interfaceBlock(specs, profile, tree);
      else if (name === 'lines') expanded = lineBlockLines(specs, profile, tree);
      else expanded = flatSection(specs, name, tree);
      expanded.forEach(function (l) { body.push(l); });
    });
    return body;
  }

  // N = total characters of the body (first "!" through "end"), counting one newline per line
  // (IOS-BEHAVIOR §13.1).
  function byteCount(body) {
    return body.reduce(function (sum, l) { return sum + l.length + 1; }, 0);
  }

  // The full "show running-config" screen (minus the trailing prompt): Building configuration...,
  // a blank line, the byte-count header, the body, and a trailing blank line.
  function render(profile, tree, specs) {
    var body = renderBody(profile, tree, specs);
    return ['Building configuration...', '', 'Current configuration : ' + byteCount(body) + ' bytes']
      .concat(body)
      .concat(['']);
  }

  return { render: render, renderBody: renderBody, byteCount: byteCount };
});
