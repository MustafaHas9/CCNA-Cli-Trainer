// src/model/vlan.js — VLAN database, DTP outcome and what a switch port does with a frame. [P4-04]
CT.define('model/vlan', [], function () {
  'use strict';

  var RESERVED = [1002, 1003, 1004, 1005];

  function defaultName(id) { return 'VLAN' + ('000' + id).slice(-4); }

  // The VLAN database lives in flash (vlan.dat), not in the running config.
  function database(device) { return device.flash.vlans || (device.flash.vlans = {}); }
  function exists(device, id) { return id === 1 || RESERVED.indexOf(id) !== -1 || !!(device.flash.vlans && device.flash.vlans[id]); }
  function nameOf(device, id) {
    if (id === 1) return 'default';
    var v = device.flash.vlans && device.flash.vlans[id];
    return v && v.name || defaultName(id);
  }
  function ids(device) {
    return [1].concat(Object.keys(device.flash.vlans || {}).map(Number)).sort(function (a, b) { return a - b; });
  }

  function isSwitchPort(device, port) { return !!(device.running.interfaces[port] && device.running.interfaces[port].switchport); }

  // DTP: does this end of the cable trunk? peer = { device, port } or null.
  function operMode(lab, device, port, peer) {
    var mine = device.running.interfaces[port].switchport.mode;
    if (mine === 'access' || mine === 'trunk') return mine;
    var other = peer && lab.devices[peer.device];
    var far = other && isSwitchPort(other, peer.port) ? other.running.interfaces[peer.port].switchport : null;
    // A port with nonegotiate sends no DTP, so a dynamic neighbour hears nothing from it.
    var theirs = far && !far.nonegotiate ? far.mode || 'auto' : null;
    if (mine === 'desirable') return theirs === 'trunk' || theirs === 'desirable' || theirs === 'auto' ? 'trunk' : 'access';
    return theirs === 'trunk' || theirs === 'desirable' ? 'trunk' : 'access';
  }

  function allows(sp, id) { return sp.allowed === null || sp.allowed.indexOf(id) !== -1; }

  // How a frame of VLAN `id` leaves this port: null = untagged, a number = tagged, undefined = not sent.
  function egress(lab, device, port, peer, id) {
    var sp = device.running.interfaces[port].switchport;
    if (operMode(lab, device, port, peer) === 'access') return sp.accessVlan === id ? null : undefined;
    if (!allows(sp, id)) return undefined;
    return sp.nativeVlan === id ? null : id;
  }

  // Which VLAN a received frame joins (tag null = untagged), or null when the port drops it.
  function ingress(lab, device, port, peer, tag) {
    var sp = device.running.interfaces[port].switchport;
    var mode = operMode(lab, device, port, peer);
    var id;
    if (mode === 'access') id = tag === null ? sp.accessVlan : null;
    else {
      id = tag === null ? sp.nativeVlan : tag;
      if (!allows(sp, id)) id = null;
    }
    return id !== null && exists(device, id) ? id : null;
  }

  // "1,3-5" -> [1,3,4,5], or null when it is not a VLAN list.
  function parseList(text) {
    var out = [];
    var parts = String(text).split(',');
    for (var i = 0; i < parts.length; i++) {
      var m = /^(\d+)(?:-(\d+))?$/.exec(parts[i]);
      if (!m) return null;
      var lo = Number(m[1]);
      var hi = m[2] === undefined ? lo : Number(m[2]);
      if (lo < 1 || hi > 4094 || hi < lo) return null;
      for (var v = lo; v <= hi; v++) if (out.indexOf(v) === -1) out.push(v);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  // [1,3,4,5] -> "1,3-5"; null -> "1-4094"; [] -> "none".
  function formatList(list) {
    if (list === null) return '1-4094';
    var parts = [];
    for (var i = 0; i < list.length; i++) {
      var start = i;
      while (i + 1 < list.length && list[i + 1] === list[i] + 1) i++;
      parts.push(i === start ? String(list[start]) : list[start] + '-' + list[i]);
    }
    return parts.join(',') || 'none';
  }

  return {
    RESERVED: RESERVED, defaultName: defaultName, database: database, exists: exists, nameOf: nameOf, ids: ids,
    operMode: operMode, allows: allows, egress: egress, ingress: ingress, parseList: parseList, formatList: formatList
  };
});
