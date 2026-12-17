// src/model/vtp.js — VTP state of a switch (kept in flash with the VLAN database, like vlan.dat) and its revision rules. [P4-18]
CT.define('model/vtp', ['util/hash'], function (hash) {
  'use strict';

  // mode: server | client | transparent | off. domain null = not set yet ("NULL" on a fresh switch).
  function state(device) {
    if (!device.flash.vtp) device.flash.vtp = { mode: 'server', domain: null, password: null, version: 1, revision: 0, pruning: false, updater: null, modifiedAt: 0 };
    return device.flash.vtp;
  }

  // The address VTP reports as the updater: the lowest numbered SVI with an address.
  function updaterIp(device) {
    var best = null;
    Object.keys(device.running.interfaces).forEach(function (name) {
      var m = /^Vlan(\d+)$/.exec(name);
      var ifc = device.running.interfaces[name];
      if (m && ifc.ip && (best === null || Number(m[1]) < best.n)) best = { n: Number(m[1]), ip: ifc.ip.address };
    });
    return best ? best.ip : '0.0.0.0';
  }

  // A VLAN was created, renamed or deleted on this switch. Only a server counts it as a new revision.
  function changed(device, now) {
    var s = state(device);
    if (s.mode !== 'server') return;
    s.revision++;
    s.updater = updaterIp(device);
    s.modifiedAt = now;
  }

  // 16 bytes that depend on domain, password, revision and the VLAN database, so synchronised switches agree.
  function digest(device) {
    var s = state(device);
    var text = JSON.stringify([s.domain, s.password, s.revision, device.flash.vlans || {}]);
    var out = [];
    for (var i = 0; i < 4; i++) {
      var h = hash.fnv1a32(text + '#' + i);
      out.push((h >>> 24) & 255, (h >>> 16) & 255, (h >>> 8) & 255, h & 255);
    }
    return out;
  }

  return { state: state, updaterIp: updaterIp, changed: changed, digest: digest };
});