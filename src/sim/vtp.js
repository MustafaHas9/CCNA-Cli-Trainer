// src/sim/vtp.js — VTP advertisements: switches in the same domain with the same password copy the VLAN database
// of the neighbour with the higher revision. Transparent switches relay, "off" switches neither send nor relay. [P4-18]
CT.define('sim/vtp', ['model/vtp', 'model/vlan', 'model/config'], function (vtp, vlan, modelConfig) {
  'use strict';

  var MAX_ROUNDS = 20;

  function active(s) { return s.mode === 'server' || s.mode === 'client'; }

  // Trunk links between switches: { deviceId: [deviceId, ...] }.
  function links(lab, derived) {
    var out = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (device.profile.kind !== 'switch') return;
      out[id] = [];
      modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
        var cfg = device.running.interfaces[name];
        var st = derived[id][name];
        if (!cfg.switchport || !st || st.protocol !== 'up' || !st.peer) return;
        var other = lab.devices[st.peer.device];
        if (!other || other.profile.kind !== 'switch' || !other.running.interfaces[st.peer.port].switchport) return;
        if (vlan.operMode(lab, device, name, st.peer) !== 'trunk' || vlan.operMode(lab, other, st.peer.port, { device: id, port: name }) !== 'trunk') return;
        if (out[id].indexOf(st.peer.device) === -1) out[id].push(st.peer.device);
      });
    });
    return out;
  }

  // The server/client switches that hear `id`'s advertisements, directly or through transparent switches.
  function hearers(lab, graph, id) {
    var seen = {};
    seen[id] = true;
    var queue = [id];
    var found = [];
    while (queue.length) {
      var at = queue.shift();
      (graph[at] || []).forEach(function (n) {
        if (seen[n]) return;
        seen[n] = true;
        var mode = vtp.state(lab.devices[n]).mode;
        if (mode === 'off') return;
        if (mode === 'transparent') queue.push(n);
        else found.push(n);
      });
    }
    return found;
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // -> { changed } (a VLAN database or domain was replaced somewhere)
  function reconcile(lab, derived, now) {
    var graph = links(lab, derived);
    var any = false;
    for (var round = 0; round < MAX_ROUNDS; round++) {
      var moved = false;
      Object.keys(graph).forEach(function (a) {
        var from = lab.devices[a];
        var sa = vtp.state(from);
        if (!active(sa) || sa.domain === null) return;
        hearers(lab, graph, a).forEach(function (b) {
          var to = lab.devices[b];
          var sb = vtp.state(to);
          if (sb.password !== sa.password) return;
          if (sb.domain === null) { sb.domain = sa.domain; moved = true; }
          if (sb.domain !== sa.domain || sa.revision <= sb.revision) return;
          to.flash.vlans = clone(from.flash.vlans || {});
          sb.revision = sa.revision;
          sb.updater = sa.updater;
          sb.version = sa.version;
          sb.pruning = sa.pruning;
          sb.modifiedAt = now;
          moved = true;
        });
      });
      if (!moved) break;
      any = true;
    }
    return { changed: any };
  }

  return { reconcile: reconcile };
});