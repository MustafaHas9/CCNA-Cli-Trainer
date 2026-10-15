// src/challenge/validators/network-rules.js — cable health, ping and CDP rules (ARCH §8.3). [P3-02]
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
      params: { from: 'role', to: 'ip', expect: 'string' },
      describe: function (p) { return p.from + ' ' + (p.expect === 'fail' ? 'cannot ping ' : 'can ping ') + p.to; },
      check: function (view, p) {
        var reachable = view.ping(p.from, p.to).reachable;
        var pass = p.expect === 'fail' ? !reachable : reachable;
        return { pass: pass, detail: reachable ? 'the ping would succeed' : 'the ping would fail' };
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
    }
  ];
});
