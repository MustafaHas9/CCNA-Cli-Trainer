// src/sim/ipv6-addr.js — the IPv6 addresses an interface holds from its configuration: link-local, static and EUI-64. [P4-15]
CT.define('sim/ipv6-addr', ['sim/arp', 'util/ipv6', 'model/config'], function (arp, v6, modelConfig) {
  'use strict';

  function active(cfg) { return !!(cfg && cfg.ipv6 && (cfg.ipv6.enabled || cfg.ipv6.addresses.length || cfg.ipv6.autoconfig)); }

  // Loopbacks have no MAC of their own; they borrow the router's first port.
  function macOf(device, name) {
    if (modelConfig.isLoopback(name)) return arp.ifaceMac(device, modelConfig.listInterfaceNames(device.profile)[0]);
    return arp.ifaceMac(device, name);
  }

  function linkLocal(device, name) {
    var cfg = device.running.interfaces[name];
    var explicit = cfg.ipv6.addresses.filter(function (a) { return a.linkLocal; })[0];
    return explicit ? v6.parse(explicit.addr) : v6.linkLocalFrom(macOf(device, name));
  }

  // [{ addr (array), len, kind: 'link-local' | 'global', eui: boolean }]: link-local first. Autoconfigured addresses are not here (sim/ipv6).
  function staticAddrs(device, name) {
    var cfg = device.running.interfaces[name];
    if (!active(cfg)) return [];
    var out = [{ addr: linkLocal(device, name), len: 10, kind: 'link-local', eui: false }];
    cfg.ipv6.addresses.forEach(function (a) {
      if (a.linkLocal) return;
      var base = v6.parse(a.addr);
      out.push({ addr: a.eui64 ? v6.withIdentifier(v6.network(base, 64), v6.eui64(macOf(device, name))) : base, len: a.len, kind: 'global', eui: a.eui64 });
    });
    return out;
  }

  return { active: active, staticAddrs: staticAddrs, linkLocal: linkLocal, macOf: macOf };
});