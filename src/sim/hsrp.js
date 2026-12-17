// src/sim/hsrp.js — HSRP: who is active and standby for each group, virtual MACs, tracking and state-change messages. [P4-14]
CT.define('sim/hsrp', ['sim/l2-domain', 'model/config'], function (l2, modelConfig) {
  'use strict';

  var SETTLE_MS = 10000; // a router listens for one hold time before it takes a role
  var ELIGIBLE_MIN = 1;

  function hex(n, width) { var s = n.toString(16); while (s.length < width) s = '0' + s; return s; }

  function virtualMac(version, group) {
    return version === 2 ? '0000.0c9f.f' + hex(group, 3) : '0000.0c07.ac' + hex(group, 2);
  }

  function trackUp(lab, derived, deviceId, trackId) {
    var t = (lab.devices[deviceId].running.tracks || []).filter(function (x) { return x.id === trackId; })[0];
    if (!t) return true;
    var st = derived[deviceId][t.iface];
    return !!st && st.protocol === 'up';
  }

  // One participant: a router interface with a configured group, up/up and with an address.
  function members(lab, derived) {
    var list = [];
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (device.profile.kind !== 'router') return;
      modelConfig.interfaceNames(device.profile, device.running).forEach(function (name) {
        var cfg = device.running.interfaces[name];
        if (!cfg || !cfg.hsrp) return;
        Object.keys(cfg.hsrp.groups).forEach(function (g) {
          var grp = cfg.hsrp.groups[g];
          var st = derived[id][name];
          var live = !!(cfg.ip && st && st.status === 'up' && st.protocol === 'up' && grp.ip);
          var down = 0;
          grp.tracks.forEach(function (t) { if (!trackUp(lab, derived, id, t.id)) down += t.decrement; });
          list.push({ key: id + '|' + name + '|' + g, id: id, iface: name, group: Number(g), cfg: grp, version: cfg.hsrp.version, ip: cfg.ip ? cfg.ip.address : null, live: live,
            priority: Math.max(0, grp.priority - down) });
        });
      });
    });
    return list;
  }

  function ipNum(a) { return a.split('.').reduce(function (acc, o) { return acc * 256 + Number(o); }, 0); }

  function better(a, b) { return a.priority !== b.priority ? b.priority - a.priority : ipNum(b.ip) - ipNum(a.ip); }

  // Mutates device.runtime.hsrp (state per interface and group) and device.runtime.hsrpActive (incumbents).
  // -> { events: [{ device, text }], nextAt }
  function reconcile(lab, derived, now) {
    var result = { events: [], nextAt: null };
    function wake(at) { if (at > now && (result.nextAt === null || at < result.nextAt)) result.nextAt = at; }
    var all = members(lab, derived);
    var byKey = {};
    all.forEach(function (m) { byKey[m.key] = m; });

    // Groups: members that share a segment, a group number and a version.
    var segments = [];
    var assigned = {};
    all.filter(function (m) { return m.live; }).forEach(function (m) {
      if (assigned[m.key]) return;
      var seg = [m];
      assigned[m.key] = true;
      l2.endpointsFrom(lab, derived, { device: m.id, iface: m.iface }).forEach(function (e) {
        var peer = byKey[e.device + '|' + e.iface + '|' + m.group];
        if (peer && peer.live && peer.version === m.version && !assigned[peer.key]) { seg.push(peer); assigned[peer.key] = true; }
      });
      segments.push(seg);
    });

    // Forget the state of members that are no longer live.
    Object.keys(lab.devices).forEach(function (id) {
      var rt = lab.devices[id].runtime;
      rt.hsrp = rt.hsrp || {};
      Object.keys(rt.hsrp).forEach(function (k) {
        var m = byKey[id + '|' + k.replace('|', '|')];
        if (!m || !m.live) {
          var rec = rt.hsrp[k];
          if (rec.state !== 'Init') { result.events.push({ device: id, text: stateText(rec.iface, rec.group, rec.state, 'Init') }); }
          delete rt.hsrp[k];
        }
      });
    });

    segments.forEach(function (seg) {
      var group = seg[0].group;
      var version = seg[0].version;
      var anchor = lab.devices[seg.map(function (m) { return m.id; }).sort()[0]];
      anchor.runtime.hsrpActive = anchor.runtime.hsrpActive || {};
      var segKey = seg.map(function (m) { return m.id + '|' + m.iface; }).sort().join(',') + '#' + group;

      // Members join one hold time after they came up.
      seg.forEach(function (m) {
        var rt = lab.devices[m.id].runtime;
        var rec = rt.hsrp[m.iface + '|' + m.group];
        if (!rec) rec = rt.hsrp[m.iface + '|' + m.group] = { iface: m.iface, group: m.group, state: 'Init', joinedAt: now, changes: 0, lastChange: now };
        m.rec = rec;
        m.settled = now >= rec.joinedAt + SETTLE_MS;
        if (!m.settled) wake(rec.joinedAt + SETTLE_MS);
      });

      var ready = seg.filter(function (m) { return m.settled && m.priority >= ELIGIBLE_MIN; }).sort(better);
      var incumbentKey = anchor.runtime.hsrpActive[segKey];
      var incumbent = ready.filter(function (m) { return m.key === incumbentKey; })[0] || null;
      var active = null;
      if (ready.length) {
        active = incumbent || ready[0];
        if (incumbent && ready[0] !== incumbent && ready[0].cfg.preempt && ready[0].priority > incumbent.priority) {
          var at = ready[0].rec.joinedAt + SETTLE_MS + (ready[0].cfg.delay || 0) * 1000;
          if (now >= at) active = ready[0]; else wake(at);
        }
      }
      if (active) anchor.runtime.hsrpActive[segKey] = active.key; else delete anchor.runtime.hsrpActive[segKey];
      var standby = ready.filter(function (m) { return m !== active; })[0] || null;

      var mac = virtualMac(version, group);
      seg.forEach(function (m) {
        var state = !m.settled ? 'Init' : (m === active ? 'Active' : (m === standby ? 'Standby' : 'Listen'));
        var rec = m.rec;
        if (rec.state !== state) {
          stateEvents(rec, state).forEach(function (t) { result.events.push({ device: m.id, text: t }); });
          rec.state = state;
          rec.changes++;
          rec.lastChange = now;
        }
        function view(x) { return x ? { local: x === m, ip: x.ip, priority: x.priority } : null; }
        rec.vip = m.cfg.ip;
        rec.vmac = mac;
        rec.version = version;
        rec.priority = m.priority;
        rec.configured = m.cfg.priority;
        rec.active = view(active);
        rec.standby = view(standby);
        rec.down = m.cfg.tracks.filter(function (t) { return !trackUp(lab, derived, m.id, t.id); }).map(function (t) { return t.id; });
      });
    });
    return result;
  }

  function stateText(iface, group, from, to) { return '%HSRP-5-STATECHANGE: ' + iface + ' Grp ' + group + ' state ' + from + ' -> ' + to; }

  // IOS goes Init -> Listen -> Speak -> Standby -> Active; show only the steps that matter.
  function stateEvents(rec, to) {
    var from = rec.state;
    var out = [];
    if (from === 'Init' && to === 'Active') return [stateText(rec.iface, rec.group, 'Speak', 'Standby'), stateText(rec.iface, rec.group, 'Standby', 'Active')];
    if (from === 'Init' && to === 'Standby') return [stateText(rec.iface, rec.group, 'Speak', 'Standby')];
    if (from === 'Init') return [stateText(rec.iface, rec.group, 'Init', to)];
    out.push(stateText(rec.iface, rec.group, from, to));
    return out;
  }

  // The virtual addresses this device answers for right now: [{ iface, vip, vmac }].
  function activeAddresses(device) {
    var out = [];
    var table = device.runtime.hsrp || {};
    Object.keys(table).forEach(function (k) { if (table[k].state === 'Active') out.push({ iface: table[k].iface, vip: table[k].vip, vmac: table[k].vmac }); });
    return out;
  }

  return { reconcile: reconcile, activeAddresses: activeAddresses, virtualMac: virtualMac, SETTLE_MS: SETTLE_MS };
});
