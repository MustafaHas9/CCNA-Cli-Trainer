// src/sim/syslog.js — the console message text catalog (IOS-BEHAVIOR §11.1). [P1-12]
CT.define('sim/syslog', [], function () {
  'use strict';

  function linkChanged(ifcName, state) {
    return '%LINK-5-CHANGED: Interface ' + ifcName + ', changed state to ' + state;
  }
  function linkUpdown(ifcName, state) {
    return '%LINK-3-UPDOWN: Interface ' + ifcName + ', changed state to ' + state;
  }
  function lineproto(ifcName, state) {
    return '%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + ifcName + ', changed state to ' + state;
  }

  // localHalf / peerHalf: whether that end runs half duplex (IOS-BEHAVIOR §11.1).
  function duplexMismatch(localPort, localHalf, peerHost, peerPort, peerHalf) {
    function word(half) { return half ? 'half duplex' : 'not half duplex'; }
    return '%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on ' + localPort + ' (' + word(localHalf) + '), with ' +
      peerHost + ' ' + peerPort + ' (' + (peerHalf ? 'half duplex' : 'full duplex') + ').';
  }

  function nativeMismatch(localPort, localVlan, peerHost, peerPort, peerVlan) {
    return '%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ' + localPort + ' (' + localVlan + '), with ' +
      peerHost + ' ' + peerPort + ' (' + peerVlan + ').';
  }

  function ospfAdjacency(pid, neighborId, ifcName, from, to, reason) {
    return '%OSPF-5-ADJCHG: Process ' + pid + ', Nbr ' + neighborId + ' on ' + ifcName + ' from ' + from + ' to ' + to + ', ' + reason;
  }

  function ospfv3Adjacency(pid, neighborId, ifcName, from, to, reason) {
    return '%OSPFv3-5-ADJCHG: Process ' + pid + ', Nbr ' + neighborId + ' on ' + ifcName + ' from ' + from + ' to ' + to + ', ' + reason;
  }

  function eigrpAdjacency(as, address, ifcName, up, reason) {
    return '%DUAL-5-NBRCHANGE: EIGRP-IPv4 ' + as + ': Neighbor ' + address + ' (' + ifcName + ') is ' + (up ? 'up' : 'down') + ': ' + reason;
  }
  function bgpAdjacency(address, up, reason) { return '%BGP-5-ADJCHANGE: neighbor ' + address + ' ' + (up ? 'Up' : 'Down ' + reason); }
  return { bgpAdjacency: bgpAdjacency, eigrpAdjacency: eigrpAdjacency, ospfAdjacency: ospfAdjacency, ospfv3Adjacency: ospfv3Adjacency, nativeMismatch: nativeMismatch, linkChanged: linkChanged, linkUpdown: linkUpdown, lineproto: lineproto, duplexMismatch: duplexMismatch };
});
