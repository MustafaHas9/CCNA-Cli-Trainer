// src/sim/stp.js — per-VLAN spanning tree: root election, port roles and what is blocked. Converges instantly. [P4-06]
CT.define('sim/stp', ['model/config', 'model/vlan', 'sim/channel'], function (modelConfig, vlan, channel) {
  'use strict';

  var DEFAULT_PRIORITY = 32768;

  function defaultCost(speed) {
    if (speed >= 10000) return 2;
    if (speed >= 2000) return 3;
    if (speed >= 1000) return 4;
    if (speed >= 200) return 12;
    return speed >= 100 ? 19 : 100;
  }

  function isSwitch(device) { return device.profile.kind === 'switch'; }

  function switchPorts(device) {
    return modelConfig.listInterfaceNames(device.profile).filter(function (n) { return !!device.running.interfaces[n].switchport; });
  }

  // Does this up port take part in the VLAN's tree?
  function carries(lab, derived, id, port, v) {
    var device = lab.devices[id];
    var st = derived[id][port];
    return st.protocol === 'up' && vlan.exists(device, v) && vlan.egress(lab, device, port, st.peer, v) !== undefined;
  }

  // Lexicographic "a is better than b" over [root priority, root mac, cost, sender priority, sender mac, sender port, port].
  function better(a, b) {
    for (var i = 0; i < a.length; i++) {
      if (a[i] < b[i]) return true;
      if (a[i] > b[i]) return false;
    }
    return false;
  }

  function instance(lab, derived, v) {
    var bridges = {};
    var channels = channel.compute(lab, derived);
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      if (!isSwitch(device) || device.runtime.state === 'booting') return;
      var names = switchPorts(device);
      var bundled = channels[id];
      var ports = names.filter(function (p) { return !bundled.portToGroup[p] && carries(lab, derived, id, p, v); }).map(function (p) {
        var cfg = device.running.interfaces[p].stp;
        var oper = derived[id][p].oper;
        return {
          name: p, number: names.indexOf(p) + 1, priority: cfg.priority,
          cost: cfg.cost === null ? defaultCost(oper.speed) : cfg.cost,
          edge: cfg.portfast, half: oper.duplex === 'half', role: 'Desg',
          guard: cfg.guard === null ? (device.running.stp.loopguardDefault ? 'loop' : null) : (cfg.guard === 'none' ? null : cfg.guard),
          filter: modelConfig.bpduFilterOn(device.running, device.running.interfaces[p])
        };
      });
      // Each working bundle is one port, numbered 64 for Port-channel 1 upward.
      Object.keys(bundled.groups).forEach(function (n) {
        var g = bundled.groups[n];
        // A routed Port-channel is not a switch port, so it has no place in the tree.
        if (!g.up || g.routed || !g.bundled.some(function (p) { return carries(lab, derived, id, p, v); })) return;
        var cfg = device.running.interfaces['Port-channel' + n].stp;
        ports.push({
          name: 'Port-channel' + n, members: g.bundled, number: 63 + Number(n), priority: cfg.priority,
          cost: cfg.cost === null ? defaultCost(g.speed) : cfg.cost, edge: false, half: false, role: 'Desg'
        });
      });
      if (!ports.length) return;
      var configured = device.running.stp.priority[v];
      bridges[id] = {
        id: id, priority: (configured === undefined ? DEFAULT_PRIORITY : configured) + v,
        configured: configured === undefined ? DEFAULT_PRIORITY : configured,
        mac: device.profile.baseMac, ports: ports, rootPort: null
      };
    });

    function portOf(id, name) {
      var b = bridges[id];
      return b ? b.ports.filter(function (p) { return p.name === name; })[0] : undefined;
    }
    // The switch at the far end, when both ends are in this VLAN's tree.
    function far(id, port) {
      var peer = derived[id][port.members ? port.members[0] : port.name].peer;
      if (!peer || peer.device === id) return null;
      var other = portOf(peer.device, channel.logical(channels, peer.device, peer.port));
      // A BPDU-filtered end neither sends nor receives BPDUs, so the two switches do not see each other.
      return other && !port.filter && !other.filter ? { bridge: bridges[peer.device], port: other } : null;
    }

    var ids = Object.keys(bridges);
    ids.forEach(function (id) {
      var b = bridges[id];
      b.root = { priority: b.priority, mac: b.mac };
      b.cost = 0;
    });
    ids.forEach(function () {
      ids.forEach(function (id) {
        var b = bridges[id];
        var best = [b.priority, b.mac, 0, b.priority, b.mac, 0, 0];
        var via = null;
        var root = { priority: b.priority, mac: b.mac };
        function consider(p) {
          p.inconsistent = null;
          var n = far(id, p);
          if (!n) return;
          var offer = [n.bridge.root.priority, n.bridge.root.mac, n.bridge.cost + p.cost, n.bridge.priority, n.bridge.mac,
            n.port.priority * 1000 + n.port.number, p.priority * 1000 + p.number];
          // Root guard: a superior BPDU on such a port is ignored and the port is held in root-inconsistent state.
          if (p.guard === 'root') {
            p.inconsistent = better([offer[0], offer[1]], [root.priority, root.mac]) ? 'root' : null;
            if (p.inconsistent) return;
          }
          if (better(offer, best)) { best = offer; via = p.name; root = n.bridge.root; }
        }
        b.ports.forEach(function (p) { if (p.guard !== 'root') consider(p); });
        b.ports.forEach(function (p) { if (p.guard === 'root') consider(p); });
        b.root = root;
        b.cost = best[2];
        b.rootPort = via;
      });
    });

    ids.forEach(function (id) {
      var b = bridges[id];
      b.isRoot = b.root.mac === b.mac;
      b.ports.forEach(function (p) {
        if (p.name === b.rootPort) { p.role = 'Root'; return; }
        if (p.inconsistent) return; // root-inconsistent: designated but discarding
        var n = far(id, p);
        if (!n) return;
        var mine = [b.root.priority, b.root.mac, b.cost, b.priority, b.mac, p.priority * 1000 + p.number];
        var theirs = [n.bridge.root.priority, n.bridge.root.mac, n.bridge.cost, n.bridge.priority, n.bridge.mac, n.port.priority * 1000 + n.port.number];
        if (better(theirs, mine)) p.role = 'Altn';
      });
    });
    return bridges;
  }

  // The VLANs a switch runs a tree for.
  function vlansOf(lab, derived, id) {
    var device = lab.devices[id];
    return vlan.ids(device).filter(function (v) {
      return switchPorts(device).some(function (p) { return carries(lab, derived, id, p, v); });
    });
  }

  // blocked(deviceId, port, vlan) -> true when spanning tree discards that VLAN on that port.
  function blocker(lab, derived) {
    var cache = {};
    return function (id, port, v) {
      var tree = cache[v] || (cache[v] = instance(lab, derived, v));
      return !!tree[id] && tree[id].ports.some(function (p) {
        return (p.role === 'Altn' || !!p.inconsistent) && (p.name === port || (p.members && p.members.indexOf(port) !== -1));
      });
    };
  }

  // Every port a guard is holding down: [{ device, port, vlan, kind: 'Root' }].
  function inconsistent(lab, derived) {
    var out = [];
    var seen = {};
    Object.keys(lab.devices).forEach(function (id) { if (isSwitch(lab.devices[id])) vlansOf(lab, derived, id).forEach(function (v) { seen[v] = true; }); });
    Object.keys(seen).map(Number).sort(function (a, b) { return a - b; }).forEach(function (v) {
      var tree = instance(lab, derived, v);
      Object.keys(tree).forEach(function (id) {
        tree[id].ports.forEach(function (p) { if (p.inconsistent) out.push({ device: id, port: p.name, vlan: v, kind: p.inconsistent }); });
      });
    });
    return out;
  }

  return { instance: instance, vlansOf: vlansOf, blocker: blocker, inconsistent: inconsistent };
});
