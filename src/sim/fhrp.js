// src/sim/fhrp.js — VRRP and GLBP: master/AVG election, GLBP forwarders and load balancing, virtual MACs, state messages. [P4-23]
CT.define('sim/fhrp', ['sim/l2-domain', 'sim/arp', 'model/config'], function (l2, arp, modelConfig) {
  'use strict';

  var SETTLE_MS = { vrrp: 3100, glbp: 10000 };
  var MAX_FORWARDERS = 4;

  function hex(n, width) { var s = n.toString(16); while (s.length < width) s = '0' + s; return s; }
  function vrrpMac(group) { return '0000.5e00.01' + hex(group, 2); }
  function glbpMac(group, fwd) { return '0007.b400.' + hex(group, 2) + hex(fwd, 2); }
  function ipNum(a) { return a.split('.').reduce(function (acc, o) { return acc * 256 + Number(o); }, 0); }
  function better(a, b) { return a.priority !== b.priority ? b.priority - a.priority : ipNum(b.ip) - ipNum(a.ip); }

  function trackUp(lab, derived, deviceId, trackId) {
    var t = (lab.devices[deviceId].running.tracks || []).filter(function (x) { return x.id === trackId; })[0];
    if (!t) return true;
    var st = derived[deviceId][t.iface];
    return !!st && st.protocol === 'up';
  }

  // Every configured group of one protocol on a routing interface: { key, id, iface, group, proto, cfg, ip, live, priority, weight }.
  function members(lab, derived, proto) {
    var list = [];
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!modelConfig.canRoute(device)) return;
      modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
        var cfg = device.running.interfaces[name];
        if (!cfg || !cfg[proto]) return;
        Object.keys(cfg[proto].groups).forEach(function (g) {
          var grp = cfg[proto].groups[g];
          var st = derived[id][name];
          var live = !!(cfg.ip && st && st.status === 'up' && st.protocol === 'up' && grp.ip);
          var down = 0;
          grp.tracks.forEach(function (t) { if (!trackUp(lab, derived, id, t.id)) down += t.decrement; });
          var owner = proto === 'vrrp' && cfg.ip && grp.ip === cfg.ip.address;
          list.push({
            key: proto + '|' + id + '|' + name + '|' + g, id: id, iface: name, group: Number(g), proto: proto, cfg: grp, ip: cfg.ip ? cfg.ip.address : null, live: live,
            priority: proto === 'vrrp' ? (owner ? 255 : Math.max(1, grp.priority - down)) : grp.priority,
            weight: proto === 'glbp' ? Math.max(0, grp.weight.value - down) : 0, owner: !!owner
          });
        });
      });
    });
    return list;
  }

  function statesFor(proto) { return proto === 'vrrp' ? { top: 'Master', other: 'Backup' } : { top: 'Active', other: 'Listen' }; }

  function stateText(proto, iface, group, from, to) {
    return '%' + (proto === 'vrrp' ? 'VRRP' : 'GLBP') + '-6-STATECHANGE: ' + iface + ' Grp ' + group + ' state ' + from + ' -> ' + to;
  }

  function stateEvents(proto, rec, to) {
    var from = rec.state;
    if (from === 'Init' && to === 'Master') return [stateText(proto, rec.iface, rec.group, 'Init', 'Backup'), stateText(proto, rec.iface, rec.group, 'Backup', 'Master')];
    if (from === 'Init' && to === 'Active') return [stateText(proto, rec.iface, rec.group, 'Speak', 'Standby'), stateText(proto, rec.iface, rec.group, 'Standby', 'Active')];
    if (from === 'Init' && to === 'Standby') return [stateText(proto, rec.iface, rec.group, 'Speak', 'Standby')];
    return [stateText(proto, rec.iface, rec.group, from, to)];
  }

  // -> { events: [{ device, text }], nextAt }. Mutates device.runtime.fhrp (a record per interface and group).
  function reconcile(lab, derived, now) {
    var result = { events: [], nextAt: null };
    function wake(at) { if (at > now && (result.nextAt === null || at < result.nextAt)) result.nextAt = at; }
    var byKey = {};
    var live = [];
    ['vrrp', 'glbp'].forEach(function (proto) {
      members(lab, derived, proto).forEach(function (m) { byKey[m.key] = m; if (m.live) live.push(m); });
    });

    Object.keys(lab.devices).forEach(function (id) {
      var rt = lab.devices[id].runtime;
      rt.fhrp = rt.fhrp || {};
      Object.keys(rt.fhrp).forEach(function (k) {
        var m = byKey[rt.fhrp[k].key];
        if (!m || !m.live) {
          var rec = rt.fhrp[k];
          if (rec.state !== 'Init') result.events.push({ device: id, text: stateText(rec.proto, rec.iface, rec.group, rec.state, 'Init') });
          delete rt.fhrp[k];
        }
      });
    });

    // Segments: members of one protocol that share a link and a group number.
    var assigned = {};
    var segments = [];
    live.forEach(function (m) {
      if (assigned[m.key]) return;
      var seg = [m];
      assigned[m.key] = true;
      l2.endpointsFrom(lab, derived, { device: m.id, iface: m.iface }).forEach(function (e) {
        var peer = byKey[m.proto + '|' + e.device + '|' + e.iface + '|' + m.group];
        if (peer && peer.live && !assigned[peer.key]) { seg.push(peer); assigned[peer.key] = true; }
      });
      segments.push(seg);
    });

    segments.forEach(function (seg) {
      var proto = seg[0].proto;
      var group = seg[0].group;
      var names = statesFor(proto);
      var anchor = lab.devices[seg.map(function (m) { return m.id; }).sort()[0]];
      anchor.runtime.fhrpActive = anchor.runtime.fhrpActive || {};
      anchor.runtime.fhrpFwd = anchor.runtime.fhrpFwd || {};
      var segKey = proto + ':' + seg.map(function (m) { return m.id + '|' + m.iface; }).sort().join(',') + '#' + group;
      var settle = SETTLE_MS[proto];

      seg.forEach(function (m) {
        var rt = lab.devices[m.id].runtime;
        var rk = proto + '|' + m.iface + '|' + m.group;
        var rec = rt.fhrp[rk];
        if (!rec) rec = rt.fhrp[rk] = { key: m.key, proto: proto, iface: m.iface, group: m.group, state: 'Init', joinedAt: now, changes: 0, lastChange: now };
        m.rec = rec;
        m.settled = now >= rec.joinedAt + settle;
        if (!m.settled) wake(rec.joinedAt + settle);
      });

      var ready = seg.filter(function (m) { return m.settled; }).sort(better);
      var incumbentKey = anchor.runtime.fhrpActive[segKey];
      var incumbent = ready.filter(function (m) { return m.key === incumbentKey; })[0] || null;
      var top = null;
      if (ready.length) {
        top = incumbent || ready[0];
        var challenger = ready[0];
        var preempts = challenger.owner || (proto === 'vrrp' ? challenger.cfg.preempt : challenger.cfg.preempt);
        if (incumbent && challenger !== incumbent && preempts && challenger.priority > incumbent.priority) {
          var at = challenger.rec.joinedAt + settle + (challenger.owner ? 0 : (challenger.cfg.delay || 0) * 1000);
          if (now >= at) top = challenger; else wake(at);
        }
      }
      if (top) anchor.runtime.fhrpActive[segKey] = top.key; else delete anchor.runtime.fhrpActive[segKey];
      var second = ready.filter(function (m) { return m !== top; })[0] || null;

      // GLBP forwarders: each settled member owns the next free forwarder number (1-4); the AVG is served first.
      var fwdMap = null;
      var forwarders = [];
      if (proto === 'glbp') {
        fwdMap = anchor.runtime.fhrpFwd[segKey] = anchor.runtime.fhrpFwd[segKey] || {};
        Object.keys(fwdMap).forEach(function (k) { if (!ready.some(function (m) { return m.key === k; })) delete fwdMap[k]; });
        var order = top ? [top].concat(ready.filter(function (m) { return m !== top; }).sort(function (a, b) { return a.rec.joinedAt - b.rec.joinedAt || better(a, b); })) : [];
        order.forEach(function (m) {
          if (fwdMap[m.key]) return;
          for (var n = 1; n <= MAX_FORWARDERS; n++) {
            if (Object.keys(fwdMap).every(function (k) { return fwdMap[k] !== n; })) { fwdMap[m.key] = n; return; }
          }
        });
        ready.forEach(function (m) {
          if (!fwdMap[m.key]) return;
          forwarders.push({ num: fwdMap[m.key], key: m.key, device: m.id, iface: m.iface, ip: m.ip, mac: glbpMac(group, fwdMap[m.key]), id: arp.ifaceMac(lab.devices[m.id], m.iface), weight: m.weight, lower: m.cfg.weight.lower, upper: m.cfg.weight.upper });
        });
        forwarders.sort(function (a, b) { return a.num - b.num; });
      }

      seg.forEach(function (m) {
        var state = !m.settled ? 'Init' : (m === top ? names.top : (proto === 'glbp' && m === second ? 'Standby' : names.other));
        var rec = m.rec;
        if (rec.state !== state) {
          stateEvents(proto, rec, state).forEach(function (t) { result.events.push({ device: m.id, text: t }); });
          rec.state = state;
          rec.changes++;
          rec.lastChange = now;
        }
        function view(x) { return x ? { local: x === m, ip: x.ip, priority: x.priority } : null; }
        rec.vip = m.cfg.ip;
        rec.priority = m.priority;
        rec.configured = m.cfg.priority;
        rec.owner = m.owner;
        if (proto === 'vrrp') { rec.vmac = vrrpMac(group); rec.master = view(top); }
        else {
          rec.active = view(top);
          rec.standby = view(second);
          rec.forwarders = forwarders.map(function (f) { return Object.assign({}, f, { local: f.key === m.key }); });
          rec.weight = m.weight;
          rec.members = ready.map(function (x) { return { ip: x.ip, mac: arp.ifaceMac(lab.devices[x.id], x.iface), local: x === m }; });
          var mine = forwarders.filter(function (f) { return f.key === m.key; })[0];
          rec.fwdState = mine ? 'Active' : 'Listen';
          if (mine && rec.fwd !== mine.num) {
            result.events.push({ device: m.id, text: '%GLBP-6-FWDSTATECHANGE: ' + m.iface + ' Grp ' + group + ' Fwd ' + mine.num + ' state Listen -> Active' });
            rec.fwd = mine.num;
          }
        }
        rec.down = m.cfg.tracks.filter(function (t) { return !trackUp(lab, derived, m.id, t.id); }).map(function (t) { return t.id; });
      });
    });
    return result;
  }

  // The virtual addresses this device answers pings for: a VRRP master, any settled GLBP member.
  function activeAddresses(device) {
    var out = [];
    var table = device.runtime.fhrp || {};
    Object.keys(table).forEach(function (k) {
      var r = table[k];
      if (r.proto === 'vrrp' && r.state === 'Master') out.push({ iface: r.iface, vip: r.vip, vmac: r.vmac });
      if (r.proto === 'glbp' && r.state !== 'Init') out.push({ iface: r.iface, vip: r.vip, vmac: null });
    });
    return out;
  }

  // Who answers ARP for a virtual address on this segment, and with which MAC: -> a domain endpoint plus { vmac } or null.
  // GLBP's AVG hands out the forwarders' MACs: round-robin and weighted by the requester's position among the hosts, host-dependent by its name.
  function resolveVip(lab, domain, address, requester) {
    var i;
    for (i = 0; i < domain.length; i++) {
      var table = lab.devices[domain[i].device].runtime.fhrp || {};
      var recs = Object.keys(table).map(function (k) { return table[k]; });
      for (var j = 0; j < recs.length; j++) {
        var r = recs[j];
        if (r.vip !== address || r.iface !== domain[i].iface) continue;
        if (r.proto === 'vrrp' && r.state === 'Master') return Object.assign({}, domain[i], { vmac: r.vmac });
        if (r.proto === 'glbp' && r.state === 'Active' && r.forwarders && r.forwarders.length) {
          var members = r.forwarders.map(function (f) { return f.device; });
          var hosts = [];
          domain.forEach(function (e) { if (members.indexOf(e.device) === -1 && hosts.indexOf(e.device) === -1) hosts.push(e.device); });
          if (members.indexOf(requester) === -1 && hosts.indexOf(requester) === -1) hosts.push(requester); // the asking host is not in its own segment list
          hosts.sort();
          var ordinal = Math.max(0, hosts.indexOf(requester));
          var pool = r.forwarders.filter(function (f) { return f.weight >= f.lower; });
          if (!pool.length) pool = r.forwarders;
          var mode = lab.devices[domain[i].device].running.interfaces[r.iface].glbp.groups[r.group].balancing;
          var pick;
          if (mode === 'host-dependent') {
            var h = 0;
            for (var c = 0; c < requester.length; c++) h = (h * 31 + requester.charCodeAt(c)) % 9973;
            pick = pool[h % pool.length];
          } else if (mode === 'weighted') {
            var wheel = [];
            pool.forEach(function (f) { for (var w = 0; w < Math.max(1, Math.round(f.weight / 10)); w++) wheel.push(f); });
            pick = wheel[ordinal % wheel.length];
          } else pick = pool[ordinal % pool.length];
          var target = domain.filter(function (e) { return e.device === pick.device && e.iface === pick.iface; })[0] || domain[i];
          return Object.assign({}, target, { vmac: pick.mac });
        }
      }
    }
    return null;
  }

  return { reconcile: reconcile, activeAddresses: activeAddresses, resolveVip: resolveVip, vrrpMac: vrrpMac, glbpMac: glbpMac };
});