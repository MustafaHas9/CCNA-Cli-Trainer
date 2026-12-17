// src/sim/mac-table.js — a switch's dynamic MAC address table: what it learns, when it ages out (ARCH §9.6). [P2-09]
CT.define('sim/mac-table', ['sim/arp', 'sim/cdp', 'model/vlan', 'model/config', 'sim/stp', 'sim/channel'], function (arp, cdp, vlan, modelConfig, stp, channel) {
  'use strict';

  var AGE_MS = 300000;

  function learn(device, mac, port, nowMs, vlanId) {
    vlanId = vlanId || 1;
    var table = device.runtime.macTable;
    for (var i = 0; i < table.length; i++) {
      if (table[i].mac === mac && table[i].vlan === vlanId) { table[i].port = port; table[i].learnedAt = nowMs; return; }
    }
    table.push({ vlan: vlanId, mac: mac, port: port, learnedAt: nowMs });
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
      return modelConfig.typeDefForName(name, device.profile).kind === 'l2' && !!device.running.interfaces[name].switchport;
    });
  }

  // CDP frames from a peer that has CDP on (globally and on its port) teach the switch the peer port's MAC.
  function learnFromCdp(lab, derived, nowMs) {
    var blocked = stp.blocker(lab, derived);
    var channels = channel.compute(lab, derived);
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (device.profile.kind !== 'switch') return;
      switchPorts(device).forEach(function (port) {
        var st = derived[id][port];
        if (st.protocol !== 'up' || !st.peer) return;
        var peer = lab.devices[st.peer.device];
        if (!cdp.portSpeaks(peer, st.peer.port)) return;
        var vlanId = vlan.ingress(lab, device, port, st.peer, null);
        if (vlanId !== null && !blocked(id, port, vlanId)) learn(device, arp.ifaceMac(peer, st.peer.port).toLowerCase(), channel.logical(channels, id, port), nowMs, vlanId);
      });
    });
  }

  // A ping teaches every switch it crosses: the sender on the port it came in on, the answerer on the way out.
  function learnFromPing(lab, derived, plan, nowMs) {
    if (!plan.reachable) return;
    var channels = channel.compute(lab, derived);
    plan.hops.forEach(function (hop) {
      hop.path.forEach(function (step) {
        var here = lab.devices[step.device];
        if (step.inPort) learn(here, hop.from.mac.toLowerCase(), channel.logical(channels, step.device, step.inPort), nowMs, step.vlan);
        if (step.outPort) learn(here, hop.to.mac.toLowerCase(), channel.logical(channels, step.device, step.outPort), nowMs, step.vlan);
      });
    });
  }

  return { learn: learn, entries: entries, clear: clear, learnFromCdp: learnFromCdp, learnFromPing: learnFromPing, AGE_MS: AGE_MS };
});
