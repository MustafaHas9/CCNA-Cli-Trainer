// src/commands/show/interfaces.js — "show interfaces [name]": full per-interface detail (IOS-BEHAVIOR §14.4). [P1-12]
CT.define('commands/show/interfaces', ['util/ip', 'util/mac', 'model/config'], function (ip, mac, modelConfig) {
  'use strict';

  function duplexSpeedLabel(ifc) {
    var duplex = ifc.duplex === 'auto' ? 'Auto-duplex' : ifc.duplex.charAt(0).toUpperCase() + ifc.duplex.slice(1) + '-duplex';
    var speed = ifc.speed === 'auto' ? 'Auto Speed' : ifc.speed + 'Mb/s';
    return duplex + ', ' + speed;
  }

  function firstLine(name, derived) {
    if (derived.status === 'administratively down') return name + ' is administratively down, line protocol is ' + derived.protocol + ' (disabled)';
    if (derived.status === 'up') return name + ' is up, line protocol is ' + derived.protocol + ' (connected)';
    return name + ' is down, line protocol is ' + derived.protocol + ' (notconnect)';
  }

  // BW/DLY reflect the interface type's rated speed (Phase 1 never operationally negotiates;
  // P2-05 revisits this once link state/counters exist).
  function bwDly(typeDef) {
    var maxSpeed = Math.max.apply(null, typeDef.speeds || [100]);
    if (maxSpeed >= 1000) return { bw: 1000000, dly: 10 };
    if (maxSpeed >= 100) return { bw: 100000, dly: 100 };
    return { bw: 10000, dly: 100 };
  }

  function renderInterface(ctx, name) {
    var ifc = ctx.config.interfaces[name];
    var derived = ctx.lab.iface(name);
    var typeDef = modelConfig.typeDefForName(name, ctx.profile);
    var order = modelConfig.listInterfaceNames(ctx.profile);
    var address = mac.fromSeed(ctx.profile.macSeed, order.indexOf(name));
    var rate = bwDly(typeDef);

    var lines = [
      firstLine(name, derived),
      '  Hardware is CN Gigabit Ethernet, address is ' + address + ' (bia ' + address + ')'
    ];
    if (ifc.ip) lines.push('  Internet address is ' + ifc.ip.address + '/' + ip.maskToPrefix(ifc.ip.mask));
    lines.push('  MTU 1500 bytes, BW ' + rate.bw + ' Kbit, DLY ' + rate.dly + ' usec,');
    lines.push('     reliability 255/255, txload 1/255, rxload 1/255');
    lines.push('  Encapsulation ARPA, loopback not set');
    lines.push('  Keepalive set (10 sec)');
    lines.push('  ' + duplexSpeedLabel(ifc) + ', media type is RJ45');
    lines.push('  output flow-control is unsupported, input flow-control is unsupported');
    lines.push('  ARP type: ARPA, ARP Timeout 04:00:00, ');
    lines.push('  Last input 00:00:08, output 00:00:05, output hang never');
    lines.push('  Last clearing of "show interface" counters never');
    lines.push('  Input queue: 0/75/0 (size/max/drops); Total output drops: 0');
    lines.push('  Queueing strategy: fifo');
    lines.push('  Output queue :0/40 (size/max)');
    lines.push('  5 minute input rate 0 bits/sec, 0 packets/sec');
    lines.push('  5 minute output rate 0 bits/sec, 0 packets/sec');
    lines.push('     0 packets input, 0 bytes, 0 no buffer');
    lines.push('     Received 0 broadcasts, 0 runts, 0 giants, 0 throttles');
    lines.push('     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored, 0 abort');
    lines.push('     0 watchdog, 0 multicast, 0 pause input');
    lines.push('     0 input packets with dribble condition detected');
    lines.push('     0 packets output, 0 bytes, 0 underruns');
    lines.push('     0 output errors, 0 collisions, 1 interface resets');
    lines.push('     0 unknown protocol drops');
    lines.push('     0 babbles, 0 late collision, 0 deferred');
    lines.push('     0 lost carrier, 0 no carrier');
    lines.push('     0 output buffer failures, 0 output buffers swapped out');
    return lines;
  }

  return {
    id: 'show.interfaces',
    modes: ['user-exec', 'priv-exec'],
    syntax: 'show interfaces [<interface:if>]',
    pipe: true,
    help: { interfaces: 'Interface status and configuration', '<interface:if>': 'Interface name' },
    run: function (ctx) {
      var names = ctx.args.if ? [ctx.args.if] : modelConfig.listInterfaceNames(ctx.profile);
      var lines = [];
      names.forEach(function (name, i) {
        if (i > 0) lines.push('');
        renderInterface(ctx, name).forEach(function (l) { lines.push(l); });
      });
      ctx.out.lines(lines);
    }
  };
});
