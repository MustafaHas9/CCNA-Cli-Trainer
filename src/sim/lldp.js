// src/sim/lldp.js — which LLDP neighbours a device hears, and what each entry says (IEEE 802.1AB as Cisco IOS shows it).
CT.define('sim/lldp', ['model/config', 'model/ifname'], function (modelConfig, ifname) {
  'use strict';

  // LLDP is one-way per port: this device hears a neighbour only if it is listening (lldp run + receive)
  // and the neighbour is talking (lldp run + transmit) on the cabled port.
  function listens(device, port) {
    var l = device.running.lldp;
    var ifc = device.running.interfaces[port];
    return !!(l && l.run && ifc && ifc.lldp && ifc.lldp.receive);
  }

  function talks(device, port) {
    var l = device.running.lldp;
    var ifc = device.running.interfaces[port];
    return !!(l && l.run && ifc && ifc.lldp && ifc.lldp.transmit);
  }

  // A layer 3 switch advertises router capability only once "ip routing" is on.
  function enabledCapabilities(device) {
    return (device.profile.lldp ? device.profile.lldp.capabilities : []).filter(function (c) { return c !== 'R' || device.profile.kind !== 'switch' || device.running.ipRouting; });
  }

  // lab, derived (sim/derive.deriveLab), nowMs, protocolUpAt(deviceId, port) -> ms the line protocol came up, chassisMac(deviceId) -> "0060.5c2b.8d00".
  // -> [{ localPort, localShort, deviceName, port, portShort, holdtime, capabilities, enabledCapabilities, ... }] in port order.
  function neighbors(lab, derived, deviceId, nowMs, protocolUpAt, chassisMac) {
    var device = lab.devices[deviceId];
    var out = [];
    modelConfig.listInterfaceNames(device.profile).forEach(function (name) {
      var st = derived[deviceId][name];
      if (!st || !st.peer || st.protocol !== 'up') return;
      var peer = lab.devices[st.peer.device];
      if (!listens(device, name) || !talks(peer, st.peer.port)) return;
      var since = protocolUpAt(deviceId, name);
      if (since == null || nowMs < since) return;
      var p = peer.running.lldp;
      out.push({
        localPort: name,
        localShort: ifname.short(name, device.profile),
        deviceName: peer.running.hostname,
        port: st.peer.port,
        portShort: ifname.short(st.peer.port, peer.profile),
        // The neighbour's own hold time, counting down and refreshed every neighbour timer.
        holdtime: p.holdtime - (Math.floor((nowMs - since) / 1000) % p.timer),
        capabilities: peer.profile.lldp ? peer.profile.lldp.capabilities : [],
        enabledCapabilities: enabledCapabilities(peer),
        chassisId: chassisMac(st.peer.device),
        versionLines: peer.profile.showVersion.slice(0, peer.profile.showVersion.indexOf('')),
        duplex: derived[st.peer.device][st.peer.port].oper.duplex,
        speed: derived[st.peer.device][st.peer.port].oper.speed
      });
    });
    return out;
  }

  return { neighbors: neighbors, listens: listens, talks: talks };
});
