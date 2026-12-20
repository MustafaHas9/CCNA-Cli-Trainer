// src/challenge/view.js — the read-only window validators use to look at a running challenge lab (ARCH §8.3). [P3-02]
CT.define('challenge/view', [
  'engine/matcher', 'engine/tokenizer', 'engine/running-config', 'sim/derive', 'sim/ping', 'sim/stp', 'sim/channel', 'sim/ospf', 'sim/ospfv3', 'sim/eigrp', 'sim/bgp', 'sim/ipv6', 'sim/routing', 'sim/ntp', 'model/ifname'
], function (matcher, tokenizer, runningConfig, derive, ping, stp, channel, ospf, ospfv3, eigrp, bgp, ipv6, routing, ntp, ifname) {
  'use strict';

  // opts: { lab, deviceId(role), registry, facade(role) (the controller's ctx.lab for that device), modeOf(role) }
  function create(opts) {
    var lab = opts.lab;
    var registry = opts.registry;

    function specs() { return Object.keys(registry.specsById).map(function (id) { return registry.specsById[id]; }); }
    function device(role) { return lab.devices[opts.deviceId(role)]; }

    function derived(role) { return derive.deriveLab(lab)[opts.deviceId(role)]; }

    // The spec a command resolves to (abbreviations, "do" and "no" all handled): { specId, negated } or null.
    function resolveCommand(text, role, modeId) {
      var dev = device(role);
      var tok = tokenizer.tokenize(text);
      if (!tok.tokens.length) return null;
      var env = { roots: registry.roots, modes: registry.modes, paramTypes: registry.paramTypes, deviceKind: dev.profile.kind, profile: dev.profile, rawLine: text };
      var resolved = matcher.resolve(tok.tokens, modeId || 'priv-exec', env);
      if (resolved.result.type !== 'ok') return null;
      var accepts = resolved.result.node.accepts;
      for (var i = 0; i < accepts.length; i++) {
        if (!accepts[i].stub) return { specId: accepts[i].specId, negated: !!accepts[i].negated };
      }
      return null;
    }

    return {
      device: device,
      config: function (role) { return device(role).running; },
      profile: function (role) { return device(role).profile; },
      derived: derived,
      // Any spelling of an interface ("g0/0", "Gi 0/0") -> the canonical name, or null.
      iface: function (role, text) {
        var r = ifname.parse(String(text), device(role).profile);
        return r.ok ? r.name : null;
      },
      running: function (role) {
        var d = device(role);
        return runningConfig.renderBody(d.profile, d.running, specs()).join('\n');
      },
      startup: function (role) { return device(role).startupText; },
      commandLog: function (role) { return device(role).runtime.commandLog; },
      resolveCommand: resolveCommand,
      // Pure plan, no ARP or log side effects.
      // Would this packet cross the lab? (access lists included) -> { delivered, denied }
      flow: function (role, ip, pkt) { return ping.flow(lab, derive.deriveLab(lab), opts.deviceId(role), ip, pkt); },
      ping: function (role, ip, source) { return ping.plan(lab, derive.deriveLab(lab), opts.deviceId(role), ip, { srcIp: source || null }); },
      // One switch's view of a VLAN's spanning tree, or null.
      stp: function (role, vlanId) { return stp.instance(lab, derive.deriveLab(lab), vlanId)[opts.deviceId(role)] || null; },
      // One router's OSPF state and its routing table.
      ospf: function (role) { return ospf.compute(lab, derive.deriveLab(lab))[opts.deviceId(role)] || null; },
      bgp: function (role) { return bgp.compute(lab, derive.deriveLab(lab), routing.baseTable)[opts.deviceId(role)] || null; },
      eigrp: function (role) { return eigrp.compute(lab, derive.deriveLab(lab))[opts.deviceId(role)] || null; },
      ospfv3: function (role) { return ospfv3.compute(lab, derive.deriveLab(lab))[opts.deviceId(role)] || null; },
      ipv6Table: function (role) { return ipv6.table(lab, derive.deriveLab(lab), opts.deviceId(role)); },
      routes: function (role) { return routing.table(lab, derive.deriveLab(lab), opts.deviceId(role)); },
      // NTP state of one device: { synced, stratum, reference, assocs }.
      ntp: function (role) { return ntp.status(lab, derive.deriveLab(lab), opts.deviceId(role), 0); },
      // One switch's EtherChannel groups.
      etherchannel: function (role) { return channel.compute(lab, derive.deriveLab(lab))[opts.deviceId(role)]; },
      cdpNeighbors: function (role) { return opts.facade(role).cdpNeighbors(); },
      lldpNeighbors: function (role) { return opts.facade(role).lldpNeighbors(); },
      modeOf: function (role) { return opts.modeOf(role); },
      // The answer a player picked in a quiz challenge (index) or null.
      selectedChoice: function () { var v = opts.selected ? opts.selected() : null; return v === undefined ? null : v; }
    };
  }

  return { create: create };
});
