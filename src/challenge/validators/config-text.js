// src/challenge/validators/config-text.js — rules that read the saved or rendered configuration text (ARCH §8.3). [P3-02]
CT.define('challenge/validators/config-text', [], function () {
  'use strict';

  function trimmedLines(text) { return text.split('\n').map(function (l) { return l.replace(/\s+$/, ''); }); }

  // Does `line` appear in `text` - when `under` is given, only inside that parent's indented block?
  function contains(text, line, under) {
    var lines = trimmedLines(text);
    if (!under) return lines.some(function (l) { return l.trim() === line.trim(); });
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].trim() !== under.trim() || /^\s/.test(lines[i])) continue;
      for (var j = i + 1; j < lines.length && /^\s/.test(lines[j]); j++) {
        if (lines[j].trim() === line.trim()) return true;
      }
    }
    return false;
  }

  function where(p) { return '"' + p.line + '"' + (p.under ? ' under "' + p.under + '"' : ''); }

  return [
    {
      rule: 'startup.saved',
      params: { device: 'role' },
      describe: function (p) { return p.device + ' startup-config is saved'; },
      check: function (view, p) {
        var startup = view.startup(p.device);
        if (startup === null || startup === undefined) return { pass: false, detail: 'no startup-config' };
        return { pass: startup === view.running(p.device), detail: startup === view.running(p.device) ? 'startup matches running' : 'startup is out of date' };
      }
    },
    {
      rule: 'startup.contains',
      params: { device: 'role', line: 'string', 'under?': 'string' },
      describe: function (p) { return p.device + ' startup-config has ' + where(p); },
      check: function (view, p) {
        var startup = view.startup(p.device);
        if (!startup) return { pass: false, detail: 'no startup-config' };
        var found = contains(startup, p.line, p.under);
        return { pass: found, detail: found ? 'line present' : 'line not saved' };
      }
    },
    {
      // An escape hatch: it reads the rendered running-config, never what was typed.
      rule: 'running.contains',
      params: { device: 'role', line: 'string', 'under?': 'string' },
      describe: function (p) { return p.device + ' running-config has ' + where(p); },
      check: function (view, p) {
        var found = contains(view.running(p.device), p.line, p.under);
        return { pass: found, detail: found ? 'line present' : 'line not in the running-config' };
      }
    }
  ];
});
