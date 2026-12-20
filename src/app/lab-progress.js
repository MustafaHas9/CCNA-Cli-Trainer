// src/app/lab-progress.js — what is remembered about each lab: the best score, unfinished work and how the last finish went. [P3-04]
CT.define('app/lab-progress', ['app/actions'], function (actions) {
  'use strict';

  var LOG_MAX = 200; // newest commands kept per device; lab checks look these up

  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  // handle: an open lab. -> { devices: [{ id, runningText, startupText, flash, log }] }, or null if nothing was typed.
  function capture(handle, registry) {
    var lab = handle.inst.lab;
    var saved = actions.captureLab(lab, registry).devices.map(function (d) {
      return { id: d.id, runningText: d.runningText, startupText: d.startupText, flash: d.flash, log: lab.devices[d.id].runtime.commandLog.slice(-LOG_MAX) };
    });
    return { devices: copy(saved) };
  }

  function touched(work) { return !!work && work.devices.some(function (d) { return d.log.length > 0; }); }

  // Before the consoles are created: put the saved configuration and command history back on the devices.
  function restore(lab, work, registry) {
    if (!work || !actions.restoreLab(lab, work, registry)) return false;
    work.devices.forEach(function (saved) {
      var d = lab.devices[saved.id];
      if (d) d.runtime.commandLog = copy(saved.log || []);
    });
    return true;
  }

  // The store the lab screen uses. Records live under progress.labs, so backups carry them.
  function store(persist) {
    function all() { return persist.get('progress').labs || {}; }
    function write(id, change, quiet) {
      var labs = copy(all());
      labs[id] = Object.assign({}, labs[id], change, { updatedAt: persist.now() });
      persist.set('progress', Object.assign({}, persist.get('progress'), { labs: labs }), { quiet: quiet });
    }
    return {
      get: function (id) { return all()[id] || {}; },
      saveBest: function (id, score) {
        if (all()[id] && all()[id].best >= score) return;
        write(id, { best: score }, false);
      },
      // Work in progress is saved often, so it does not count towards the "time to back up" warning.
      saveWork: function (id, work) {
        if (JSON.stringify((all()[id] || {}).work || null) === JSON.stringify(work)) return;
        write(id, { work: work }, true);
      },
      // Every task done: how it went ({ at, elapsed, minutes, overTime, hints, solution }). The saved work is dropped, so the lab is no longer
      // "in progress"; work is set to null (not left out) so a backup merge cannot bring an older copy of it back.
      saveDone: function (id, done) { write(id, { done: done, work: null }, false); }
    };
  }

  return { capture: capture, touched: touched, restore: restore, store: store };
});
