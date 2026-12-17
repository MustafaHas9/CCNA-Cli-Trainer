// src/sim/derive.js — derived (operational) interface state from config and the cabling (ARCH §9). [P1-12, P2-03]
CT.define('sim/derive', ['model/config', 'model/topology', 'sim/link-state', 'model/vlan', 'sim/channel'], function (modelConfig, topology, linkState, vlan, channel) {
  'use strict';

  // Config-only view, used until a caller can supply the lab: no cable means never up.
  // -> { status: 'administratively down'|'down'|'up', protocol: 'down'|'up' }
  function deriveInterface(ifcConfig) {
    if (ifcConfig.shutdown) return { status: 'administratively down', protocol: 'down' };
    return { status: 'down', protocol: 'down' };
  }

  function errdisabled(device, port) { return !!(device.runtime.errdisabled && device.runtime.errdisabled[port]); }

  function endFor(device, port) {
    var ifc = device.running.interfaces[port];
    return {
      admin: ifc.shutdown || errdisabled(device, port) ? 'down' : 'up',
      booting: device.runtime.state === 'booting',
      speed: ifc.speed === 'auto' ? 'auto' : Number(ifc.speed), // the speed keyword is stored as typed (a string)
      duplex: ifc.duplex,
      caps: modelConfig.typeDefForName(port, device.profile).speeds
    };
  }

  function portState(ifc, link, peer, oper, mismatch, device, name) {
    var admin = ifc.shutdown ? 'down' : 'up';
    var errd = admin === 'up' && errdisabled(device, name);
    var sec = device.runtime.portSec && device.runtime.portSec[name];
    return {
      admin: admin,
      link: link ? 'up' : 'down',
      protocol: link ? 'up' : 'down',
      status: admin === 'down' ? 'administratively down' : (link ? 'up' : 'down'),
      portStatus: admin === 'down' ? 'disabled' : (errd ? 'err-disabled' : (link ? 'connected' : 'notconnect')),
      errdisabled: errd,
      secBlocked: !!(sec && sec.blocked),
      peer: peer,
      oper: oper,
      mismatch: !!mismatch
    };
  }

  function virtualState(device, name, anyPortUp) {
    var ifc = device.running.interfaces[name];
    var typeDef = modelConfig.typeDefForName(name, device.profile);
    var admin = ifc.shutdown ? 'down' : 'up';
    var status = 'administratively down';
    var protocol = 'down';
    if (admin === 'up') {
      // The router's Vlan1 is inert (PT quirk); a switch SVI is up/down until a port in the VLAN comes up.
      status = typeDef.inert ? 'down' : 'up';
      protocol = !typeDef.inert && anyPortUp ? 'up' : 'down';
    }
    return {
      admin: admin, link: protocol, protocol: protocol, status: status,
      portStatus: admin === 'down' ? 'disabled' : (protocol === 'up' ? 'connected' : 'notconnect'),
      peer: null, oper: null, mismatch: false
    };
  }

  // -> { deviceId: { ifaceName: { admin, link, protocol, status, portStatus, peer, oper, mismatch } } }
  function deriveLab(lab) {
    var out = {};
    Object.keys(lab.devices).forEach(function (id) { out[id] = {}; });

    var anyUp = {};
    var upPorts = {}; // switch ports that are up, with their peer, to decide which SVIs come up
    var resolved = {};
    lab.links.forEach(function (l) {
      var a = lab.devices[l.a.device];
      var b = lab.devices[l.b.device];
      var r = linkState.resolve(endFor(a, l.a.port), endFor(b, l.b.port));
      resolved[l.a.device + '|' + l.a.port] = { r: r, side: 'a', peer: l.b };
      resolved[l.b.device + '|' + l.b.port] = { r: r, side: 'b', peer: l.a };
    });

    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      var anyPortUp = false;
      upPorts[id] = [];
      modelConfig.listInterfaceNames(device.profile).forEach(function (name) {
        var typeDef = modelConfig.typeDefForName(name, device.profile);
        if (typeDef.virtual) return;
        var hit = resolved[id + '|' + name];
        var up = !!(hit && hit.r.up);
        // Vlan1 comes up once any up port carries VLAN 1.
        var cfg = device.running.interfaces[name];
        if (up && (!cfg.switchport || vlan.egress(lab, device, name, hit.peer, 1) !== undefined)) anyPortUp = true;
        if (up && cfg.switchport) upPorts[id].push({ name: name, peer: hit.peer });
        out[id][name] = portState(device.running.interfaces[name], up,
          hit ? { device: hit.peer.device, port: hit.peer.port } : null,
          up ? hit.r[hit.side] : null, up && hit.r.mismatch, device, name);
      });
      anyUp[id] = anyPortUp;
    });
    var channels = channel.compute(lab, out);
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
        var def = modelConfig.typeDefForName(name, device.profile);
        if (def.kind === 'pchan') out[id][name] = channelState(device.running.interfaces[name], channels[id].groups[modelConfig.groupOf(name)], out[id]);
        else if (def.kind === 'loopback') out[id][name] = loopbackState(device.running.interfaces[name]);
        else if (def.kind === 'svi' && !def.inert) out[id][name] = virtualState(device, name, vlanCarried(lab, device, name, upPorts[id]));
        else if (def.virtual) out[id][name] = virtualState(device, name, anyUp[id]);
      });
    });
    Object.keys(lab.devices).forEach(function (id) {
      var tree = lab.devices[id].running;
      Object.keys(tree.interfaces).filter(modelConfig.isSubinterface).forEach(function (name) {
        out[id][name] = subState(tree.interfaces[name], out[id][modelConfig.parentOf(name)]);
      });
    });
    return out;
  }

  // An SVI is up/up while its VLAN exists and an up switch port carries it (access in the VLAN, or a trunk allowing it).
  function vlanCarried(lab, device, name, ports) {
    var id = modelConfig.numberOf(name);
    return vlan.exists(device, id) && ports.some(function (p) { return vlan.egress(lab, device, p.name, p.peer, id) !== undefined; });
  }

  // A Port-channel is up while at least one member is bundled; its speed is the members' sum.
  function channelState(cfg, group, ports) {
    var admin = cfg.shutdown ? 'down' : 'up';
    var up = admin === 'up' && !!group && group.up;
    // A routed Port-channel talks to whatever its first bundled member is cabled to.
    var peer = up && cfg.switchport === null && group.bundled.length ? ports[group.bundled[0]].peer : null;
    return {
      admin: admin, link: up ? 'up' : 'down', protocol: up ? 'up' : 'down',
      status: admin === 'down' ? 'administratively down' : (up ? 'up' : 'down'),
      portStatus: admin === 'down' ? 'disabled' : (up ? 'connected' : 'notconnect'),
      peer: peer, oper: up ? { speed: group.speed, duplex: 'full', speedAuto: true, duplexAuto: true } : null, mismatch: false
    };
  }

  function loopbackState(cfg) {
    var down = !!cfg.shutdown;
    return {
      admin: down ? 'down' : 'up', link: down ? 'down' : 'up', protocol: down ? 'down' : 'up',
      status: down ? 'administratively down' : 'up', portStatus: down ? 'disabled' : 'connected',
      peer: null, oper: down ? null : { speed: 8000, duplex: 'full', speedAuto: true, duplexAuto: true }, mismatch: false
    };
  }

  function subState(cfg, parent) {
    var admin = cfg.shutdown || parent.admin === 'down' ? 'down' : 'up';
    var up = admin === 'up' && parent.protocol === 'up';
    return {
      admin: admin, link: up ? 'up' : 'down', protocol: up ? 'up' : 'down',
      status: admin === 'down' ? 'administratively down' : parent.status,
      portStatus: admin === 'down' ? 'disabled' : (up ? 'connected' : 'notconnect'),
      peer: parent.peer, oper: null, mismatch: false
    };
  }

  // One device's interfaces. With the lab, includes cabling and negotiation; without it, config only.
  function deriveDevice(device, lab) {
    if (lab) return deriveLab(lab)[device.id];
    var result = {};
    Object.keys(device.running.interfaces).forEach(function (name) {
      result[name] = deriveInterface(device.running.interfaces[name]);
    });
    return result;
  }

  return { deriveInterface: deriveInterface, deriveDevice: deriveDevice, deriveLab: deriveLab };
});
