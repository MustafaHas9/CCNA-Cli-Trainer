// src/sim/port-security.js — port security, BPDU guard and err-disable: which ports shut down, and when they recover. [P4-13]
CT.define('sim/port-security', ['sim/arp', 'sim/mac-table', 'model/config', 'model/ifname'], function (arp, macTable, modelConfig, ifname) {
  'use strict';

  var DEFAULT_RECOVERY_CAUSES = ['psecure-violation', 'bpduguard'];

  function l2Ports(device) {
    return modelConfig.listInterfaceNames(device.profile).filter(function (n) { return modelConfig.typeDefForName(n, device.profile).kind === 'l2' && !!device.running.interfaces[n].switchport; });
  }

  function errdisable(device, port, cause, now, events, short) {
    device.runtime.errdisabled[port] = { cause: cause, at: now };
    events.push({ device: device.id, text: '%PM-4-ERR_DISABLE: ' + cause + ' error detected on ' + short + ', putting ' + short + ' in err-disable state' });
  }

  function recovers(cfg, cause) { return cfg.errdisable.recovery.indexOf(cause) !== -1 || cfg.errdisable.recovery.indexOf('all') !== -1; }

  // Mutates device.runtime (portSec, errdisabled) and sticky addresses in the running config.
  // -> { changed, events: [{ device, text }], nextAt (ms or null) }
  function reconcile(lab, derived, now) {
    var result = { changed: false, events: [], nextAt: null };
    function wake(at) { if (at > now && (result.nextAt === null || at < result.nextAt)) result.nextAt = at; }

    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (device.profile.kind !== 'switch' || device.runtime.state === 'booting') return;
      var cfg = device.running;
      var rt = device.runtime;
      rt.portSec = rt.portSec || {};
      rt.errdisabled = rt.errdisabled || {};
      var interval = cfg.errdisable.interval * 1000;

      Object.keys(rt.errdisabled).forEach(function (port) {
        var e = rt.errdisabled[port];
        if (!recovers(cfg, e.cause)) return;
        if (now - e.at >= interval) {
          delete rt.errdisabled[port];
          if (rt.portSec[port]) rt.portSec[port].rejected = {};
          var short = ifname.short(port, device.profile);
          result.events.push({ device: id, text: '%PM-4-ERR_RECOVER: Attempting to recover from ' + e.cause + ' err-disable state on ' + short });
          result.changed = true;
        } else wake(e.at + interval);
      });

      l2Ports(device).forEach(function (port) {
        var ifc = cfg.interfaces[port];
        var st = derived[id][port];
        var short = ifname.short(port, device.profile);
        var up = st.protocol === 'up' && !st.errdisabled;
        var c = rt.counters[port] || {};
        var settling = up && c.protocolUpAt && now < c.protocolUpAt + 1000;
        if (settling) wake(c.protocolUpAt + 1000);

        // BPDU guard: a PortFast (or explicitly guarded) port that hears a BPDU from another switch.
        if (up && !settling && st.peer && lab.devices[st.peer.device].profile.kind === 'switch') {
          var portfast = ifc.stp.portfast || (cfg.stp.portfastDefault && ifc.switchport.mode === 'access');
          var guard = ifc.stp.bpduguard === null ? (cfg.stp.bpduguardDefault && portfast) : ifc.stp.bpduguard;
          if (guard && !modelConfig.bpduFilterOn(cfg, ifc)) {
            result.events.push({ device: id, text: '%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ' + short + ' with BPDU Guard enabled. Disabling port.' });
            errdisable(device, port, 'bpduguard', now, result.events, short);
            result.changed = true;
            return;
          }
        }

        var ps = ifc.portSec;
        var state = rt.portSec[port];
        if (!ps.enabled) { if (state) { delete rt.portSec[port]; result.changed = result.changed || state.blocked; } return; }
        if (!state) state = rt.portSec[port] = { dynamic: [], rejected: {}, violations: 0, lastMac: null, lastVlan: 0, blocked: false };
        if (!up) {
          if (state.dynamic.length || state.blocked) result.changed = result.changed || state.blocked;
          state.dynamic = []; state.rejected = {}; state.blocked = false;
          return;
        }
        if (settling) return;

        if (ps.aging.time > 0) {
          var limit = ps.aging.time * 60000;
          state.dynamic = state.dynamic.filter(function (d) { if (now - d.addedAt >= limit) return false; wake(d.addedAt + limit); return true; });
        }

        // Configured and sticky addresses take precedence: dynamic ones make room for them (and when the maximum is lowered).
        while (state.dynamic.length && ps.macs.length + state.dynamic.length > ps.max) { state.dynamic.shift(); state.rejected = {}; }

        // Turning sticky learning on converts the dynamic addresses already learned.
        if (ps.sticky) { state.dynamic.forEach(function (d) { if (!ps.macs.some(function (m) { return m.mac === d.mac; })) ps.macs.push({ mac: d.mac, sticky: true }); }); state.dynamic = []; }

        var peerMac = arp.ifaceMac(lab.devices[st.peer.device], st.peer.port).toLowerCase();
        var seen = [peerMac];
        macTable.entries(device, now).forEach(function (e) { if (e.port === port && seen.indexOf(e.mac) === -1) seen.push(e.mac); });
        var vlanId = ifc.switchport.accessVlan;

        for (var i = 0; i < seen.length; i++) {
          var mac = seen[i];
          var known = ps.macs.some(function (m) { return m.mac === mac; }) || state.dynamic.some(function (d) { return d.mac === mac; });
          if (known || state.rejected[mac]) continue;
          if (ps.macs.length + state.dynamic.length < ps.max) {
            if (ps.sticky) ps.macs.push({ mac: mac, sticky: true }); else state.dynamic.push({ mac: mac, addedAt: now });
            continue;
          }
          state.rejected[mac] = true;
          state.violations++;
          state.lastMac = mac;
          state.lastVlan = vlanId;
          if (ps.violation === 'shutdown') {
            errdisable(device, port, 'psecure-violation', now, result.events, short);
            state.dynamic = [];
          }
          if (ps.violation !== 'protect') {
            result.events.push({ device: id, text: '%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ' + mac + ' on port ' + port + '.' });
          }
          if (ps.violation !== 'shutdown' && mac === peerMac) state.blocked = true;
          result.changed = true;
          if (ps.violation === 'shutdown') break;
        }
      });
    });
    return result;
  }

  // Secure addresses of one port: [{ mac, type: 'SecureConfigured'|'SecureSticky'|'SecureDynamic', vlan, remaining (minutes or null) }]
  function secureAddresses(device, port, now) {
    var ifc = device.running.interfaces[port];
    var ps = ifc && ifc.portSec;
    if (!ps || !ps.enabled) return [];
    var vlanId = ifc.switchport.accessVlan;
    var state = (device.runtime.portSec || {})[port] || { dynamic: [] };
    var list = ps.macs.map(function (m) { return { mac: m.mac, type: m.sticky ? 'SecureSticky' : 'SecureConfigured', vlan: vlanId, remaining: null }; });
    state.dynamic.forEach(function (d) {
      var left = ps.aging.time > 0 ? Math.max(0, ps.aging.time - Math.floor((now - d.addedAt) / 60000)) : null;
      list.push({ mac: d.mac, type: 'SecureDynamic', vlan: vlanId, remaining: left });
    });
    return list;
  }

  return { reconcile: reconcile, secureAddresses: secureAddresses, DEFAULT_RECOVERY_CAUSES: DEFAULT_RECOVERY_CAUSES };
});