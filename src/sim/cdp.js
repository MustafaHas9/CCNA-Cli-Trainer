// src/sim/cdp.js — which CDP neighbours a device can see, and what each entry says (ARCH §9.4). [P2-07]
CT.define('sim/cdp', ['model/config', 'model/ifname', 'model/vlan'], function (modelConfig, ifname, vlan) {
  'use strict';

  var HOLDTIME = 180;
  var REFRESH_S = 60;
  var CAPABILITY_NAMES = { R: 'Router', S: 'Switch' };

  function portSpeaks(device, port) {
    return device.running.cdp.run && device.running.interfaces[port].cdp !== false;
  }

  // The address a neighbour advertises on that port: a router's own port address, a switch's Vlan1 address.
  function advertisedIp(device, port) {
    var ifc = device.profile.kind === 'switch' && device.running.interfaces[port].switchport ? device.running.interfaces.Vlan1 : device.running.interfaces[port];
    return ifc && ifc.ip ? ifc.ip.address : null;
  }

  // The first block of "show version" (up to its first blank line): what "show cdp neighbors detail" prints as Version.
  function versionLines(profile) {
    var out = [];
    for (var i = 0; i < profile.showVersion.length && profile.showVersion[i] !== ''; i++) out.push(profile.showVersion[i]);
    return out;
  }

  // lab, derived (sim/derive.deriveLab), nowMs, protocolUpAt(deviceId, port) -> ms the line protocol came up.
  // -> [{ localPort, localShort, localCdpShort, device, port, portCdpShort, holdtime, ... }] in port order.
  function neighbors(lab, derived, deviceId, nowMs, protocolUpAt) {
    var device = lab.devices[deviceId];
    var out = [];
    modelConfig.listInterfaceNames(device.profile).forEach(function (name) {
      var st = derived[deviceId][name];
      if (!st || !st.peer || st.protocol !== 'up') return;
      var peer = lab.devices[st.peer.device];
      if (!portSpeaks(device, name) || !portSpeaks(peer, st.peer.port)) return;
      var since = protocolUpAt(deviceId, name);
      if (since == null || nowMs < since) return;
      var peerCdp = peer.profile.cdp;
      out.push({
        localPort: name,
        localCdpShort: ifname.cdpShort(name, device.profile),
        deviceName: peer.running.hostname,
        port: st.peer.port,
        portCdpShort: ifname.cdpShort(st.peer.port, peer.profile),
        holdtime: HOLDTIME - (Math.floor((nowMs - since) / 1000) % REFRESH_S),
        capability: peerCdp.capability,
        capabilityName: CAPABILITY_NAMES[peerCdp.capability] || peerCdp.capability,
        platform: peerCdp.platform,
        platformDetail: peerCdp.platformDetail,
        ip: advertisedIp(peer, st.peer.port),
        duplex: derived[st.peer.device][st.peer.port].oper.duplex,
        versionLines: versionLines(peer.profile)
      });
    });
    return out;
  }

  // Ends of cabled links that should log a duplex mismatch on this CDP tick:
  // [{ deviceId, port, localHalf, peerHost, peerPort, peerHalf }]
  function mismatchReports(lab, derived) {
    var out = [];
    lab.links.forEach(function (l) {
      var a = derived[l.a.device][l.a.port];
      if (!a.mismatch) return;
      var devA = lab.devices[l.a.device];
      var devB = lab.devices[l.b.device];
      if (!portSpeaks(devA, l.a.port) || !portSpeaks(devB, l.b.port)) return;
      var b = derived[l.b.device][l.b.port];
      out.push({ deviceId: l.a.device, port: l.a.port, localHalf: a.oper.duplex === 'half', peerHost: devB.running.hostname, peerPort: l.b.port, peerHalf: b.oper.duplex === 'half' });
      out.push({ deviceId: l.b.device, port: l.b.port, localHalf: b.oper.duplex === 'half', peerHost: devA.running.hostname, peerPort: l.a.port, peerHalf: a.oper.duplex === 'half' });
    });
    return out;
  }

  // Trunk ends whose native VLAN differs from the other end's: [{ deviceId, port, vlan, peerHost, peerPort, peerVlan }]
  function nativeMismatches(lab, derived) {
    var out = [];
    lab.links.forEach(function (l) {
      var ends = [l.a, l.b];
      if (derived[l.a.device][l.a.port].protocol !== 'up') return;
      var devices = ends.map(function (e) { return lab.devices[e.device]; });
      if (!ends.every(function (e, i) { return devices[i].running.interfaces[e.port].switchport && portSpeaks(devices[i], e.port); })) return;
      var vlans = ends.map(function (e, i) {
        var sp = devices[i].running.interfaces[e.port].switchport;
        return vlan.operMode(lab, devices[i], e.port, ends[1 - i]) === 'trunk' ? sp.nativeVlan : sp.accessVlan;
      });
      if (vlans[0] === vlans[1]) return;
      ends.forEach(function (e, i) {
        out.push({ deviceId: e.device, port: e.port, vlan: vlans[i], peerHost: devices[1 - i].running.hostname, peerPort: ends[1 - i].port, peerVlan: vlans[1 - i] });
      });
    });
    return out;
  }

  return { nativeMismatches: nativeMismatches, neighbors: neighbors,mismatchReports: mismatchReports, portSpeaks: portSpeaks };
});
