// src/sim/stp-guards.js — root guard: announces ports that enter or leave the root-inconsistent state. [P4-20]
CT.define('sim/stp-guards', ['sim/stp'], function (stp) {
  'use strict';

  function vlanName(v) { return 'VLAN' + ('000' + v).slice(-4); }

  // Compares the ports held by a guard now with the last call; the memory lives in device.runtime.guarded.
  // -> { events: [{ device, text }] }
  function reconcile(lab, derived) {
    var result = { events: [] };
    var now = {};
    stp.inconsistent(lab, derived).forEach(function (e) { now[e.device + '|' + e.port + '|' + e.vlan] = e; });
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      var before = device.runtime.guarded || {};
      var after = {};
      Object.keys(now).forEach(function (key) {
        var e = now[key];
        if (e.device !== id) return;
        after[key] = true;
        if (!before[key]) result.events.push({ device: id, text: '%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port ' + e.port + ' on ' + vlanName(e.vlan) + '.' });
      });
      Object.keys(before).forEach(function (key) {
        if (after[key]) return;
        var parts = key.split('|');
        result.events.push({ device: id, text: '%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ' + parts[1] + ' on ' + vlanName(Number(parts[2])) + '.' });
      });
      device.runtime.guarded = after;
    });
    return result;
  }

  return { reconcile: reconcile };
});