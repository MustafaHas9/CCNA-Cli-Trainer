// src/sim/l2-domain.js — which layer-3 endpoints can reach each other over up/up cables and switch ports (ARCH §9.5). [P2-08]
CT.define('sim/l2-domain', ['model/config', 'util/ip'], function (modelConfig, ip) {
  'use strict';

  // The device's layer-3 interfaces that are up/up and have an address: router routed ports, the switch's Vlan1.
  function l3Ifaces(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    var out = [];
    modelConfig.listInterfaceNames(device.profile).forEach(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      var st = derived[deviceId][name];
      var cfg = device.running.interfaces[name];
      if (def.kind === 'l2' || !cfg.ip || st.status !== 'up' || st.protocol !== 'up') return;
      out.push({ device: deviceId, iface: name, ip: cfg.ip.address, mask: cfg.ip.mask });
    });
    return out;
  }

  function isSwitch(lab, deviceId) { return lab.devices[deviceId].profile.kind === 'switch'; }

  function l2PortsUp(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    return modelConfig.listInterfaceNames(device.profile).filter(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      return def.kind === 'l2' && derived[deviceId][name].protocol === 'up';
    });
  }

  // Every layer-3 endpoint reachable from `start` ({ device, iface }) at layer 2, in discovery order, excluding
  // `start`. Phase 2 puts every switch port in VLAN 1, so a switch joins all its up ports together.
  function endpointsFrom(lab, derived, start) {
    var found = [];
    var seenSwitches = {};
    var queue = [];

    function addIfaces(deviceId) {
      l3Ifaces(lab, derived, deviceId).forEach(function (e) {
        if (!(e.device === start.device && e.iface === start.iface)) found.push(e);
      });
    }

    function visitPeer(peer) {
      if (isSwitch(lab, peer.device)) {
        if (!seenSwitches[peer.device]) { seenSwitches[peer.device] = true; queue.push(peer.device); }
        return;
      }
      l3Ifaces(lab, derived, peer.device).forEach(function (e) {
        if (e.iface === peer.port && !(e.device === start.device && e.iface === start.iface)) found.push(e);
      });
    }

    var startState = derived[start.device][start.iface];
    if (!startState || startState.status !== 'up' || startState.protocol !== 'up') return [];

    if (isSwitch(lab, start.device)) {
      seenSwitches[start.device] = true;
      queue.push(start.device);
    } else if (startState.peer) {
      visitPeer(startState.peer);
    }

    while (queue.length) {
      var sw = queue.shift();
      addIfaces(sw);
      l2PortsUp(lab, derived, sw).forEach(function (port) {
        var peer = derived[sw][port].peer;
        if (peer) visitPeer(peer);
      });
    }
    return found;
  }

  function sameSubnet(a, b, mask) { return ip.network(a, mask) === ip.network(b, mask); }

  return { l3Ifaces: l3Ifaces, endpointsFrom: endpointsFrom, sameSubnet: sameSubnet };
});
