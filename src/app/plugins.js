// src/app/plugins.js — collects modes/paramtypes/commands plugins and builds the compiled registry. [P1-08]
CT.define('app/plugins', ['engine/registry'], function (registry) {
  'use strict';

  // A command file may export a single spec object or an array of closely related specs.
  function flattenSpecs(entries) {
    var out = [];
    entries.forEach(function (e) {
      if (Array.isArray(e.exports)) {
        e.exports.forEach(function (spec) { out.push(spec); });
      } else {
        out.push(e.exports);
      }
    });
    return out;
  }

  function collect() {
    var modeEntries = CT.requireAll('modes/');
    var paramTypeEntries = CT.requireAll('paramtypes/');
    var commandEntries = CT.requireAll('commands/');

    var modes = {};
    modeEntries.forEach(function (e) { modes[e.exports.id] = e.exports; });

    var paramTypes = {};
    paramTypeEntries.forEach(function (e) { paramTypes[e.exports.name] = e.exports; });

    var specs = flattenSpecs(commandEntries);

    var built = registry.build({ specs: specs, modes: modes, paramTypes: paramTypes });

    var specsById = {};
    specs.forEach(function (s) { specsById[s.id] = s; });

    return { roots: built.roots, modes: modes, paramTypes: paramTypes, specsById: specsById };
  }

  return { collect: collect };
});
