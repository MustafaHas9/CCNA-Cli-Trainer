// src/app/challenge-env.js — gathers presets, device profiles, validator rules, day packs and the command registry. [P3-01]
CT.define('app/challenge-env', ['app/plugins'], function (plugins) {
  'use strict';

  // A plugin file exports one thing or a list of them.
  function exportsOf(entries) {
    var out = [];
    entries.forEach(function (e) {
      if (Array.isArray(e.exports)) e.exports.forEach(function (x) { out.push(x); });
      else out.push(e.exports);
    });
    return out;
  }

  function collect() {
    var presets = {};
    exportsOf(CT.requireAll('content/presets/')).forEach(function (p) { presets[p.id] = p; });

    var profiles = {};
    exportsOf(CT.requireAll('devices/')).forEach(function (p) { profiles[p.model] = p; });
    // A lab PC is the router profile with its own name and icon; it only ever uses one port.
    profiles.pc = Object.assign({}, profiles['cisco-2911'], { model: 'pc', icon: 'pc', displayName: 'PC', defaultHostname: 'PC' });

    var rules = {};
    exportsOf(CT.requireAll('challenge/validators/')).forEach(function (v) { rules[v.rule] = v; });

    var days = exportsOf(CT.requireAll('content/days/')).sort(function (a, b) { return a.day - b.day; });
    var challenges = [];
    days.forEach(function (pack) { pack.challenges.forEach(function (c) { challenges.push(c); }); });

    return { presets: presets, profiles: profiles, rules: rules, days: days, challenges: challenges, registry: plugins.collect() };
  }

  return { collect: collect };
});
