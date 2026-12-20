// src/ui/appearance.js — applies the look settings (terminal theme, canvas, icons) as attributes on <html>. [P1-15]
CT.define('ui/appearance', [], function () {
  'use strict';

  // key -> [value, label] pairs; the first pair is the fallback for a missing or unknown saved value.
  var CHOICES = {
    terminalTheme: [['light', 'Light (Packet Tracer)'], ['dark', 'Dark'], ['green', 'Green on black'], ['amber', 'Amber on black']],
    terminalFontSize: [['auto', 'Auto'], ['13', '13'], ['15', '15'], ['17', '17'], ['19', '19'], ['22', '22']],
    canvasBackground: [['white', 'Plain white'], ['grid', 'Grid'], ['dots', 'Dots'], ['dark', 'Plain dark'], ['darkgrid', 'Dark grid']],
    iconColor: [['blue', 'Cisco blue'], ['teal', 'Teal'], ['green', 'Green'], ['purple', 'Purple'], ['slate', 'Slate grey']]
  };
  var TOGGLES = ['showPortLabels', 'showLinkLights'];

  function pick(key, value) {
    var known = CHOICES[key].some(function (c) { return c[0] === value; });
    return known ? value : CHOICES[key][0][0];
  }

  // root: the <html> element (or a stand-in with setAttribute and style).
  function apply(settings, root) {
    root.setAttribute('data-terminal', pick('terminalTheme', settings.terminalTheme));
    root.setAttribute('data-canvas', pick('canvasBackground', settings.canvasBackground));
    root.setAttribute('data-icons', pick('iconColor', settings.iconColor));
    var size = pick('terminalFontSize', settings.terminalFontSize);
    if (size === 'auto') root.style.removeProperty('--term-size');
    else root.style.setProperty('--term-size', size + 'px');
    TOGGLES.forEach(function (key) {
      root.setAttribute('data-' + key.toLowerCase(), settings[key] === false ? 'off' : 'on');
    });
  }

  return { CHOICES: CHOICES, apply: apply };
});
