// src/sim/dhcp.js — DHCP: which server answers a client port, which address it gets, and the server's bindings. [P4-11]
CT.define('sim/dhcp', ['sim/l2-domain', 'sim/arp', 'sim/ping', 'model/ifname', 'util/ip'], function (l2, arp, ping, ifname, ip) {
  'use strict';

  var OFFER_DELAY_MS = 3000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  function leaseMs(pool) {
    if (pool.lease === 'infinite') return Infinity;
    var l = pool.lease || { days: 1, hours: 0, minutes: 0 };
    return ((l.days * 24 + l.hours) * 60 + l.minutes) * 60 * 1000;
  }

  function isExcluded(config, address) {
    var v = ip.parse(address);
    return config.dhcp.excluded.some(function (x) { return v >= ip.parse(x.low) && v <= ip.parse(x.high); });
  }

  function poolFor(config, address) {
    return config.dhcp.pools.filter(function (p) { return p.network && ip.network(address, p.mask) === p.network; })[0] || null;
  }

  function bindings(device) { return device.runtime.dhcpBindings || (device.runtime.dhcpBindings = []); }

  function usedInLab(lab, address) {
    return Object.keys(lab.devices).some(function (id) {
      var ifaces = lab.devices[id].running.interfaces;
      return Object.keys(ifaces).some(function (n) { return ifaces[n].ip && ifaces[n].ip.method !== 'DHCP' && ifaces[n].ip.address === address; });
    });
  }

  // The client identifier IOS builds for a router port: 00 + "cisco-<mac>-<port>" in hex.
  function clientId(mac, shortName) {
    var text = 'cisco-' + mac.toLowerCase() + '-' + shortName;
    var hex = '00';
    for (var i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16);
    return hex.replace(/(.{4})(?=.)/g, '$1.');
  }

  function allocate(lab, server, pool, mac, port, now) {
    var list = bindings(server);
    var existing = list.filter(function (b) { return b.pool === pool.name && b.mac === mac; })[0];
    if (existing) return existing;
    var first = ip.parse(pool.network) + 1;
    var last = ip.parse(ip.broadcast(pool.network, pool.mask)) - 1;
    for (var v = first; v <= last; v++) {
      var address = ip.format(v);
      if (isExcluded(server.running, address) || usedInLab(lab, address)) continue;
      if (list.some(function (b) { return b.ip === address && b.pool === pool.name; })) continue;
      var binding = { ip: address, mac: mac, port: port, pool: pool.name, start: now, end: now + leaseMs(pool) };
      list.push(binding);
      return binding;
    }
    return null;
  }

  // Routers, and multilayer switches (SVIs and routed ports), run DHCP servers, relays and clients.
  function capable(device) { return device.profile.kind === 'router' || !!device.profile.l3; }

  // Candidate servers for a client port: [{ device, pool }]; directly attached servers first, then relays.
  function servers(lab, derived, clientId_, ifaceName) {
    var domain = l2.endpointsFrom(lab, derived, { device: clientId_, iface: ifaceName });
    var direct = [];
    var relayed = [];
    domain.forEach(function (e) {
      var d = lab.devices[e.device];
      if (!capable(d)) return;
      var pool = poolFor(d.running, e.ip);
      if (pool) direct.push({ device: e.device, pool: pool, path: e.path });
      var ifc = d.running.interfaces[e.iface];
      ((ifc && ifc.dhcp && ifc.dhcp.helpers) || []).forEach(function (helper) {
        Object.keys(lab.devices).forEach(function (id) {
          var s = lab.devices[id];
          if (!capable(s) || id === e.device) return;
          var owns = Object.keys(s.running.interfaces).some(function (n) { return s.running.interfaces[n].ip && s.running.interfaces[n].ip.address === helper; });
          var relayPool = owns && poolFor(s.running, e.ip);
          // the request must reach the server, and the server's reply must find its way back to the relay's address
          if (relayPool && ping.plan(lab, derived, e.device, helper).reachable && ping.plan(lab, derived, id, e.ip).reachable) relayed.push({ device: id, pool: relayPool, path: e.path });
        });
      });
    });
    return direct.concat(relayed).filter(function (c) { return snoopPermits(lab, c.path); });
  }

  function snoopOn(device, vlanId) { var s = device.running.snooping; return !!(s && s.enabled && s.vlans.indexOf(vlanId) !== -1); }

  // DHCP snooping drops server replies that enter a snooping VLAN on an untrusted port: every switch on the way to
  // the server must trust the port that faces the server.
  function snoopPermits(lab, path) {
    return path.every(function (step) {
      var sw = lab.devices[step.device];
      if (!snoopOn(sw, step.vlan) || !step.outPort) return true;
      return !!(sw.running.interfaces[step.outPort].snoop && sw.running.interfaces[step.outPort].snoop.trust);
    });
  }

  // The snooping binding table of one switch: [{ mac, ip, vlan, port, leaseLeft (sec) }], derived from the live leases.
  function snoopBindings(lab, derived, switchId, now) {
    var out = [];
    var sw = lab.devices[switchId];
    Object.keys(lab.devices).forEach(function (id) {
      var client = lab.devices[id];
      if (!capable(client)) return;
      Object.keys(client.runtime.dhcpLease || {}).forEach(function (name) {
        var lease = client.runtime.dhcpLease[name];
        var cfg = client.running.interfaces[name];
        if (!cfg || !cfg.ip || cfg.ip.method !== 'DHCP' || lease.end <= now) return;
        servers(lab, derived, id, name).some(function (c) {
          if (c.device !== lease.serverDevice || c.pool.name !== lease.pool) return false;
          c.path.forEach(function (step) {
            if (step.device !== switchId || !step.inPort || !snoopOn(sw, step.vlan)) return;
            var port = sw.running.interfaces[step.inPort];
            if (port.snoop && port.snoop.trust) return;
            out.push({ mac: arp.ifaceMac(client, name).toLowerCase(), ip: cfg.ip.address, vlan: step.vlan, port: step.inPort, leaseLeft: Math.floor((lease.end - now) / 1000) });
          });
          return true;
        });
      });
    });
    return out;
  }

  function release(device, name) {
    var cfg = device.running.interfaces[name];
    var changed = !!(cfg.ip && cfg.ip.method === 'DHCP');
    if (changed) cfg.ip = null;
    if (device.runtime.dhcpLease) delete device.runtime.dhcpLease[name];
    if (device.runtime.dhcpPending) delete device.runtime.dhcpPending[name];
    return changed;
  }

  // Bring every DHCP client port in line with the servers that can be reached.
  // -> { changed, waiting (a lease is being negotiated: look again later), events: [{ device, text }] }
  function reconcile(lab, derived, now) {
    var result = { changed: false, waiting: false, events: [] };
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!capable(device)) return;
      Object.keys(device.running.interfaces).forEach(function (name) {
        var cfg = device.running.interfaces[name];
        if (!cfg.dhcp) return;
        var st = derived[id][name];
        var live = cfg.dhcp.client && st && st.status === 'up' && st.protocol === 'up';
        if (!live) { if (release(device, name)) result.changed = true; return; }
        var mac = arp.ifaceMac(device, name).toLowerCase();
        var leases = device.runtime.dhcpLease || (device.runtime.dhcpLease = {});
        var pending = device.runtime.dhcpPending || (device.runtime.dhcpPending = {});
        var candidates = servers(lab, derived, id, name);
        var current = leases[name];
        // Keep a lease whose server and pool are still there.
        if (current && cfg.ip && candidates.some(function (c) { return c.device === current.serverDevice && c.pool.name === current.pool; })) return;
        if (current && release(device, name)) result.changed = true;
        if (!candidates.length) { delete pending[name]; return; }
        if (pending[name] === undefined) pending[name] = now + OFFER_DELAY_MS;
        if (now < pending[name]) { result.waiting = true; return; }
        var server = lab.devices[candidates[0].device];
        var binding = allocate(lab, server, candidates[0].pool, mac, ifname.short(name, device.profile), now);
        if (!binding) { delete pending[name]; return; }
        var pool = candidates[0].pool;
        cfg.ip = { address: binding.ip, mask: pool.mask, method: 'DHCP' };
        leases[name] = { serverDevice: candidates[0].device, pool: pool.name, router: pool.routers[0] || null, dns: pool.dns.slice(), domain: pool.domain, obtainedAt: now, end: binding.end,
          server: serverAddress(lab, candidates[0].device, binding.ip, pool) };
        delete pending[name];
        result.changed = true;
        result.events.push({ device: id, text: '%DHCP-6-ADDRESS_ASSIGN: Interface ' + name + ' assigned DHCP address ' + binding.ip + ', mask ' + pool.mask + ', hostname ' + device.running.hostname });
      });
    });
    // Switches keep a snooping table that Dynamic ARP Inspection reads (sim/ping must not depend on this module).
    Object.keys(lab.devices).forEach(function (id) {
      if (lab.devices[id].profile.kind === 'switch') lab.devices[id].runtime.snoopTable = snoopBindings(lab, derived, id, now);
    });
    return result;
  }

  // The address the server uses on the client's segment (what "show dhcp lease" calls the server).
  function serverAddress(lab, serverId, clientAddress, pool) {
    var ifaces = lab.devices[serverId].running.interfaces;
    var names = Object.keys(ifaces).filter(function (n) { return ifaces[n].ip && ip.network(ifaces[n].ip.address, pool.mask) === pool.network; });
    return names.length ? ifaces[names[0]].ip.address : null;
  }

  return { reconcile: reconcile, snoopBindings: snoopBindings, bindings: bindings, clientId: clientId, leaseMs: leaseMs, DAY_MS: DAY_MS };
});
