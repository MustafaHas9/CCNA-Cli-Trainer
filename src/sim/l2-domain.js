// src/sim/l2-domain.js — which layer-3 endpoints can reach each other over up/up cables, per VLAN (ARCH §9.5). [P2-08]
CT.define('sim/l2-domain', ['model/config', 'util/ip', 'model/vlan', 'sim/stp', 'sim/channel', 'sim/ipv6-addr'], function (modelConfig, ip, vlan, stp, channel, addr6) {
  'use strict';

  // The device's layer-3 interfaces that are up/up and have an address: router ports and subinterfaces, the
  // switch's Vlan1. `tag` is the 802.1Q tag on the wire (null = untagged).
  function l3Ifaces(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    var out = [];
    modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      var st = derived[deviceId][name];
      var cfg = device.running.interfaces[name];
      if ((def.kind === 'l2' && cfg.switchport) || !cfg.ip || st.status !== 'up' || st.protocol !== 'up') return;
      var dot1q = cfg.encapsulation;
      if (modelConfig.isSubinterface(name) && !dot1q) return;
      var tag = dot1q && !dot1q.native ? dot1q.vlan : null;
      out.push({ device: deviceId, iface: name, ip: cfg.ip.address, mask: cfg.ip.mask, tag: tag });
    });
    return out;
  }

  // The IPv6 counterpart: interfaces that are up/up and hold at least a link-local address. ddrs is sim/ipv6-addr's list.
  function l3Ifaces6(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    var out = [];
    modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      var st = derived[deviceId][name];
      var cfg = device.running.interfaces[name];
      if (((def.kind === 'l2' || def.kind === 'pchan') && cfg.switchport) || !cfg.ipv6 || !st || st.status !== 'up' || st.protocol !== 'up') return;
      var dot1q = cfg.encapsulation;
      if (modelConfig.isSubinterface(name) && !dot1q) return;
      var addrs = addr6.staticAddrs(device, name);
      if (addrs.length) out.push({ device: deviceId, iface: name, ip: null, mask: null, addrs: addrs, tag: dot1q && !dot1q.native ? dot1q.vlan : null });
    });
    return out;
  }

  function isSwitch(lab, deviceId) { return lab.devices[deviceId].profile.kind === 'switch'; }
  // A frame arriving on a multilayer switch's routed port is received by that port's layer 3 interface, not bridged.
  function isSwitchPort(lab, deviceId, port) { return isSwitch(lab, deviceId) && !!lab.devices[deviceId].running.interfaces[port].switchport; }

  function l2PortsUp(lab, derived, deviceId) {
    var device = lab.devices[deviceId];
    return modelConfig.listInterfaceNames(device.profile).filter(function (name) {
      var def = modelConfig.typeDefForName(name, device.profile);
      return def.kind === 'l2' && !!device.running.interfaces[name].switchport && derived[deviceId][name].protocol === 'up';
    });
  }

  // Every layer-3 endpoint reachable from `start` ({ device, iface }) at layer 2, in discovery order, excluding
  // `start`. Each carries `path`, the switches the frame crossed: [{ device, inPort, outPort, vlan }].
  // Routers send and accept untagged frames only; a switch's management interface is in VLAN 1.
  function endpointsFrom(lab, derived, start, family) {
    var layer3 = family === 6 ? l3Ifaces6 : l3Ifaces;
    var found = [];
    var seen = {};
    var stpBlocked = stp.blocker(lab, derived);
    // A port-security port in restrict/protect mode that has rejected its neighbour passes nothing either way.
    function blocked(id, port, vlanId) { return !!(derived[id][port] && derived[id][port].secBlocked) || stpBlocked(id, port, vlanId); }
    var queue = [];

    function add(e, path) {
      if (e.device === start.device && e.iface === start.iface) return;
      found.push({ device: e.device, iface: e.iface, ip: e.ip, mask: e.mask, addrs: e.addrs, path: path });
    }

    function visitSwitch(id, vlanId, inPort, path) {
      var key = id + '|' + vlanId;
      if (seen[key]) return;
      seen[key] = true;
      queue.push({ device: id, vlan: vlanId, inPort: inPort, path: path });
    }

    function receive(peer, tag, path) {
      if (isSwitchPort(lab, peer.device, peer.port)) {
        var device = lab.devices[peer.device];
        var from = derived[peer.device][peer.port].peer;
        var id = vlan.ingress(lab, device, peer.port, from, tag);
        if (id !== null && !blocked(peer.device, peer.port, id)) visitSwitch(peer.device, id, peer.port, path);
        return;
      }
      // A bundled member port hears for its Port-channel (a routed Port-channel owns the address).
      var heard = isSwitch(lab, peer.device) ? channel.logical(channel.compute(lab, derived), peer.device, peer.port) : peer.port;
      layer3(lab, derived, peer.device).forEach(function (e) {
        if (modelConfig.parentOf(e.iface) === heard && e.tag === tag) add(e, path);
      });
    }

    var startState = derived[start.device][start.iface];
    if (!startState || startState.status !== 'up' || startState.protocol !== 'up') return [];
    if (isSwitch(lab, start.device) && modelConfig.isSvi(start.iface)) visitSwitch(start.device, modelConfig.numberOf(start.iface), null, []);
    else if (startState.peer) {
      var own = layer3(lab, derived, start.device).filter(function (e) { return e.iface === start.iface; })[0];
      receive(startState.peer, own ? own.tag : null, []);
    }

    while (queue.length) {
      var at = queue.shift();
      var sw = lab.devices[at.device];
      // The switch's own SVI for this VLAN hears the frame.
      layer3(lab, derived, at.device).filter(function (e) { return modelConfig.isSvi(e.iface) && modelConfig.numberOf(e.iface) === at.vlan; }).forEach(function (e) {
        add(e, at.path.concat([{ device: at.device, inPort: at.inPort, outPort: null, vlan: at.vlan }]));
      });
      l2PortsUp(lab, derived, at.device).forEach(function (port) {
        if (port === at.inPort) return;
        var peer = derived[at.device][port].peer;
        if (!peer) return;
        var tag = vlan.egress(lab, sw, port, peer, at.vlan);
        if (tag === undefined || blocked(at.device, port, at.vlan)) return;
        receive(peer, tag, at.path.concat([{ device: at.device, inPort: at.inPort, outPort: port, vlan: at.vlan }]));
      });
    }
    return found;
  }

  function sameSubnet(a, b, mask) { return ip.network(a, mask) === ip.network(b, mask); }

  return { l3Ifaces: l3Ifaces, l3Ifaces6: l3Ifaces6, endpointsFrom: endpointsFrom, sameSubnet: sameSubnet };
});
