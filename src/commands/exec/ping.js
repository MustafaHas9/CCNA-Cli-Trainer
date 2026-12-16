// src/commands/exec/ping.js — "ping <target>": five ICMP echos answered (or not) by the lab's state (IOS-BEHAVIOR §14.11). [P2-08]
CT.define('commands/exec/ping', ['util/hash', 'util/ip'], function (hash, ip) {
  'use strict';

  var COUNT = 5;
  var MODES = ['user-exec', 'priv-exec'];

  // "!" arrives in 50-150 ms (seeded per target and echo); "." after the 2 s timeout. Without realisticDelays the
  // waits shrink to nothing / 20 ms so a ping reads instantly.
  function waitMs(ok, realistic, target, i) {
    if (!realistic) return ok ? 0 : 20;
    return ok ? 50 + Math.floor(hash.mulberry32(hash.fnv1a32(target + i))() * 100) : 2000;
  }

  function summary(ok, sent) {
    var percent = sent ? Math.floor(ok * 100 / sent) : 0;
    var line = 'Success rate is ' + percent + ' percent (' + ok + '/' + sent + ')';
    return ok ? line + ', round-trip min/avg/max = 0/0/1 ms' : line;
  }

  return [
    {
      id: 'exec.ping',
      modes: MODES,
      syntax: 'ping <word:target>',
      help: { ping: 'Send echo messages', '<word:target>': 'Ping destination address or hostname' },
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

        var plan = ctx.lab.planPing(target);
        ctx.out.lines(['', 'Type escape sequence to abort.',
          'Sending ' + COUNT + ', 100-byte ICMP Echos to ' + target + ', timeout is 2 seconds:']);

        var sent = 0;
        var ok = 0;
        try {
          for (var i = 0; i < COUNT; i++) {
            var answered = plan.reachable && !(i === 0 && plan.arpNeeded);
            yield ctx.sleep(waitMs(answered, realistic, target, i));
            // A router that has no route answers with an ICMP unreachable: IOS alternates U and dot.
            ctx.out.write(answered ? '!' : (plan.unreachable && i % 2 === 0 ? 'U' : '.'));
            sent++;
            if (answered) ok++;
            if (i === 0) ctx.lab.commitPing(plan);
          }
        } catch (e) {
          if (e.name !== 'Interrupt') throw e;
        }
        ctx.out.print('');
        ctx.out.lines([summary(ok, sent), '']);
      }
    },
    {
      id: 'exec.ping.extended',
      modes: ['priv-exec'],
      syntax: 'ping',
      help: { ping: 'Send echo messages' },
      run: function (ctx) { ctx.out.print('% Trainer: "extended ping" is not implemented yet.'); }
    }
  ];
});
