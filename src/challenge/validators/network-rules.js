// src/challenge/validators/network-rules.js — cable health, ping, CDP and LLDP rules (ARCH §8.3). [P3-02]
CT.define('challenge/validators/network-rules', [], function () {
  'use strict';

  return [
    {
      // ARCH lists "link? or a, b"; a link is named here by either of its ports.
      rule: 'link.noDuplexMismatch',
      params: { device: 'role', interface: 'string' },
      describe: function (p) { return 'the cable on ' + p.device + ' ' + p.interface + ' has no duplex mismatch'; },
      check: function (view, p) {
        var name = view.iface(p.device, p.interface);
        var state = name && view.derived(p.device)[name];
        if (!state) return { pass: false, detail: 'no such interface' };
        return { pass: !state.mismatch, detail: state.mismatch ? 'the two ends disagree on duplex' : 'duplex agrees (or the link is down)' };
      }
    },
    {
      rule: 'ping',
      params: { from: 'role', to: 'ip', expect: 'string', 'source?': 'ip' },
      describe: function (p) { return p.from + ' ' + (p.expect === 'fail' ? 'cannot ping ' : 'can ping ') + p.to + (p.source ? ' from ' + p.source : ''); },
      check: function (view, p) {
        var reachable = view.ping(p.from, p.to, p.source).reachable;
        var pass = p.expect === 'fail' ? !reachable : reachable;
        return { pass: pass, detail: reachable ? 'the ping would succeed' : 'the ping would fail' };
      }
    },
    {
      // Would a packet of this kind get from one device to an address, given the access lists on the way?
      rule: 'traffic',
      params: { from: 'role', to: 'ip', proto: 'string', 'source?': 'ip', 'port?': 'int', expect: 'string' },
      describe: function (p) {
        var what = p.proto + (p.port ? '/' + p.port : '') + ' traffic from ' + (p.source || p.from) + ' to ' + p.to;
        return what + (p.expect === 'permit' ? ' is permitted' : ' is blocked');
      },
      check: function (view, p) {
        var pkt = { proto: p.proto, src: p.source || null, sport: 49152, dport: p.port || null, established: false, icmp: p.proto === 'icmp' ? 'echo' : null };
        var delivered = view.flow(p.from, p.to, pkt).delivered;
        return { pass: p.expect === 'permit' ? delivered : !delivered, detail: delivered ? 'the packet would get through' : 'an access list or a missing route stops it' };
      }
    },
    {
      rule: 'cdp.neighbor',
      params: { device: 'role', interface: 'string', neighbor: 'string' },
      describe: function (p) { return p.device + ' ' + p.interface + ' sees CDP neighbor ' + p.neighbor; },
      check: function (view, p) {
        var name = view.iface(p.device, p.interface);
        var found = view.cdpNeighbors(p.device).filter(function (n) { return n.localPort === name && n.deviceName === p.neighbor; });
        return { pass: found.length > 0, detail: found.length ? 'neighbor listed' : 'no such neighbor on that port' };
      }
    },
    {
      rule: 'lldp.neighbor',
      params: { device: 'role', interface: 'string', neighbor: 'string' },
      describe: function (p) { return p.device + ' ' + p.interface + ' sees LLDP neighbor ' + p.neighbor; },
      check: function (view, p) {
        var name = view.iface(p.device, p.interface);
        var found = view.lldpNeighbors(p.device).filter(function (n) { return n.localPort === name && n.deviceName === p.neighbor; });
        return { pass: found.length > 0, detail: found.length ? 'neighbor listed' : 'LLDP is off, a direction is disabled, or nothing is cabled there' };
      }
    }
  ];
});
