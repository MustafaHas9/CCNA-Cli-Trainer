// src/sim/channel.js — EtherChannel bundling: which member ports end up in their Port-channel (LACP, PAgP, on). [P4-07]
CT.define('sim/channel', ['model/config'], function (modelConfig) {
  'use strict';

  var FAMILY = { on: null, active: 'LACP', passive: 'LACP', desirable: 'PAgP', auto: 'PAgP' };

  // Can these two negotiating modes bundle? Same protocol, and at least one end must start the conversation.
  function compatible(a, b) {
    if (a === 'on' || b === 'on' || FAMILY[a] !== FAMILY[b]) return false;
    return !(a === 'passive' && b === 'passive') && !(a === 'auto' && b === 'auto');
  }

  // -> { deviceId: { groups: { N: { number, proto, members: [{ port, mode, state }], bundled: [port], speed, up } },
  //                  portToGroup: { port: N } } }     state: P bundled, I stand-alone, D down.
  // `derived` need only hold the physical ports' state.
  function compute(lab, derived) {
    var out = {};
    Object.keys(lab.devices).forEach(function (id) {
      var device = lab.devices[id];
      var groups = {};
      var portToGroup = {};
      out[id] = { groups: groups, portToGroup: portToGroup };
      if (device.profile.kind !== 'switch') return;

      modelConfig.listInterfaceNames(device.profile).forEach(function (port) {
        var channel = device.running.interfaces[port].channel;
        if (!channel) return;
        var g = groups[channel.group] || (groups[channel.group] = { number: channel.group, proto: null, members: [], bundled: [], speed: 0, up: false });
        g.members.push({ port: port, mode: channel.mode, state: 'D' });
      });

      Object.keys(groups).forEach(function (n) {
        var g = groups[n];
        var po = device.running.interfaces['Port-channel' + n];
        var chosen = null;
        g.proto = FAMILY[g.members[0].mode] || null;
        g.members.forEach(function (m) {
          var st = derived[id][m.port];
          if (st.protocol !== 'up') return;
          m.state = 'I';
          if (po && po.shutdown) return;
          if (m.mode === 'on') { m.state = 'P'; return; }
          var peer = st.peer;
          var remote = peer && lab.devices[peer.device].running.interfaces[peer.port].channel;
          if (!remote || !compatible(m.mode, remote.mode)) return;
          var key = peer.device + '|' + remote.group;
          if (chosen === null) chosen = key;
          if (key === chosen) m.state = 'P';
        });
        g.members.forEach(function (m) {
          if (m.state !== 'P') return;
          g.bundled.push(m.port);
          portToGroup[m.port] = Number(n);
          g.speed += derived[id][m.port].oper.speed;
        });
        g.up = g.bundled.length > 0;
        g.routed = po ? po.switchport === null : device.running.interfaces[g.members[0].port].switchport === null;
      });
    });
    return out;
  }

  // The name a frame is learned or blocked on: the Port-channel when the port is bundled.
  function logical(channels, id, port) {
    var n = channels[id].portToGroup[port];
    return n ? 'Port-channel' + n : port;
  }

  return { compute: compute, logical: logical, compatible: compatible, FAMILY: FAMILY };
});
