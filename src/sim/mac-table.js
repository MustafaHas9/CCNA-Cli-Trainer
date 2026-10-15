// src/sim/mac-table.js — a switch's dynamic MAC address table: what it learns, when it ages out (ARCH §9.6). [P2-09]
CT.define('sim/mac-table', ['sim/arp', 'sim/cdp', 'model/config'], function (arp, cdp, modelConfig) {
  'use strict';

  var AGE_MS = 300000;
  var VLAN = 1; // Phase 5 adds per-VLAN learning

  function learn(device, mac, port, nowMs) {
    var table = device.runtime.macTable;
    for (var i = 0; i < table.length; i++) {
      if (table[i].mac === mac) { table[i].port = port; table[i].learnedAt = nowMs; return; }
    }
    table.push({ vlan: VLAN, mac: mac, port: port, learnedAt: nowMs });
  }

  // Entries still alive at nowMs, in the order they were first learned. Expired ones are dropped for good.
  function entries(device, nowMs) {
    device.runtime.macTable = device.runtime.macTable.filter(function (e) { return nowMs - e.learnedAt < AGE_MS; });
    return device.runtime.macTable;
  }

  // filter: { address } or { interface } or none. Removes the matching dynamic entries.
  function clear(device, filter) {
    device.runtime.macTable = device.runtime.macTable.filter(function (e) {
      if (filter && filter.address) return e.mac !== filter.address;
      if (filter && filter.interface) return e.port !== filter.interface;
      return false;
    });
  }

  function switchPorts(device) {
    return modelConfig.listInterfaceNames(device.profile).filter(function (name) {
      return modelConfig.typeDefForName(name, device.profile).kind === 'l2';
    });
  }

  // CDP frames from a peer that has CDP on (globally and on its port) teach the switch the peer port's MAC.
  function learnFromCdp(lab, derived, nowMs) {
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (device.profile.kind !== 'switch') return;
      switchPorts(device).forEach(function (port) {
        var st = derived[id][port];
        if (st.protocol !== 'up' || !st.peer) return;
        var peer = lab.devices[st.peer.device];
        if (cdp.portSpeaks(peer, st.peer.port)) learn(device, arp.ifaceMac(peer, st.peer.port).toLowerCase(), port, nowMs);
      });
    });
  }

  // A ping teaches a directly attached switch both ends' MACs: the source on the port facing it, the target likewise.
  function learnFromPing(lab, derived, plan, nowMs) {
    if (!plan.reachable || !plan.target || !plan.source) return;
    [[plan.source, plan.target], [plan.target, plan.source]].forEach(function (pair) {
      var here = lab.devices[pair[0].device];
      if (here.profile.kind !== 'switch') return;
      switchPorts(here).forEach(function (port) {
        var st = derived[here.id][port];
        if (st.protocol === 'up' && st.peer && st.peer.device === pair[1].device) learn(here, pair[1].mac.toLowerCase(), port, nowMs);
      });
    });
  }

  return { learn: learn, entries: entries, clear: clear, learnFromCdp: learnFromCdp, learnFromPing: learnFromPing, AGE_MS: AGE_MS };
});
