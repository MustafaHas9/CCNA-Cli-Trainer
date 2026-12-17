// src/commands/exec/traceroute.js — "traceroute <address>": one line per hop, three probes each. [P4-02]
CT.define('commands/exec/traceroute', ['util/ip', 'util/text'], function (ip, text) {
  'use strict';

  var MAX_TTL = 30;

  function line(ttl, what) { return text.padLeft(ttl, 3) + ' ' + what; }

  return {
    id: 'exec.traceroute',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'traceroute <word:target>',
    help: { traceroute: 'Trace route to destination', '<word:target>': 'Trace route to destination address or hostname' },
    run: function* (ctx) {
      var target = ctx.args.target;
      var realistic = !!ctx.session.settings.realisticDelays;
      if (ip.parse(target) === null) {
        var lookup = ctx.config.ip.domainLookup;
        ctx.out.print('Translating "' + target + '"' + (lookup ? '...domain server (255.255.255.255)' : ''));
        if (lookup && realistic) yield ctx.sleep(3000);
        ctx.out.print('% Unrecognized host or address, or protocol not running.');
        ctx.out.print('');
        return;
      }

      var path = ctx.lab.traceRoute(target);
      ctx.out.lines(['Type escape sequence to abort.', 'Tracing the route to ' + target,
        'VRF info: (vrf in name/id, vrf out name/id)']);
      try {
        for (var ttl = 1; ttl <= MAX_TTL; ttl++) {
          var hop = path.hops[ttl - 1];
          var last = path.done && ttl === path.hops.length;
          yield ctx.sleep(hop && hop.ip ? (realistic ? 60 : 0) : (realistic ? 9000 : 20));
          if (hop && hop.deniedHere) {
            // An inbound access list on this router refused the probe: it answers "!A" (administratively prohibited).
            ctx.out.print(line(ttl, hop.ip + ' !A  *  !A '));
            break;
          }
          if (hop && hop.prohibited) {
            ctx.out.print(line(ttl, hop.ip + ' 0 msec 0 msec 0 msec'));
            ctx.out.print(line(ttl + 1, hop.ip + ' !A  *  !A '));
            break;
          }
          if (!hop || !hop.ip) {
            ctx.out.print(line(ttl, ' *  *  * '));
          } else if (hop.unreachable) {
            // The same router answers the next TTL with "host unreachable", rate limited to every other probe.
            ctx.out.print(line(ttl, hop.ip + ' 0 msec 0 msec 0 msec'));
            ctx.out.print(line(ttl + 1, hop.ip + ' !H  *  !H '));
            break;
          } else {
            // A router rate limits "port unreachable", so the destination's middle probe goes unanswered.
            ctx.out.print(line(ttl, hop.ip + (last ? ' 1 msec *  0 msec' : ' 0 msec 0 msec 0 msec')));
          }
          if (last) break;
        }
      } catch (e) {
        if (e.name !== 'Interrupt') throw e;
      }
      ctx.out.print('');
    }
  };
});
