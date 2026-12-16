// src/sim/arp.js — interface MAC addresses and each device's ARP table (ARCH §9.5). [P2-08]
CT.define('sim/arp', ['util/mac', 'model/config'], function (mac, modelConfig) {
  'use strict';

  // A router port's MAC comes from the profile seed by port position; on a switch Vlan1 carries the base MAC and the
  // front-panel ports follow it (IOS-BEHAVIOR §14.4, §14.5).
  function ifaceMac(device, name) {
    name = modelConfig.parentOf(name); // subinterfaces share their port's address
    var order = modelConfig.listInterfaceNames(device.profile);
    if (device.profile.baseMac) {
      var ports = order.filter(function (n) { return n !== 'Vlan1'; });
      var base = device.profile.baseMac.replace(/\./g, '');
      var n = name === 'Vlan1' ? 0 : ports.indexOf(name) + 1;
      return mac.format(base.slice(0, 8) + (parseInt(base.slice(8), 16) + n).toString(16), { upper: true });
    }
    return mac.format(mac.fromSeed(device.profile.macSeed, order.indexOf(name)), { upper: true });
  }

  function lookup(device, ip) {
    var found = null;
    device.runtime.arp.forEach(function (e) { if (e.ip === ip) found = e; });
    return found;
  }

  function learn(device, ip, macAddr, ifName, nowMs) {
    var existing = lookup(device, ip);
    if (existing) { existing.mac = macAddr; existing.ifName = ifName; return; }
    device.runtime.arp.push({ ip: ip, mac: macAddr, ifName: ifName, learnedAt: nowMs });
  }

  // "show arp" rows: this device's own interface addresses (age "-") then what it has learned.
  function table(device, nowMs) {
    var rows = [];
    modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
      var cfg = device.running.interfaces[name];
      if (cfg.ip) rows.push({ ip: cfg.ip.address, age: '-', mac: ifaceMac(device, name), ifName: name });
    });
    device.runtime.arp.forEach(function (e) {
      rows.push({ ip: e.ip, age: String(Math.floor((nowMs - e.learnedAt) / 60000)), mac: e.mac, ifName: e.ifName });
    });
    return rows;
  }

  return { ifaceMac: ifaceMac, lookup: lookup, learn: learn, table: table };
});
