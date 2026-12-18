// src/commands/show/interfaces.js — "show interfaces [name]": full per-interface detail (IOS-BEHAVIOR §14.4, §14.5). [P1-12, P2-01]
CT.define('commands/show/interfaces', ['util/ip', 'util/mac', 'model/config', 'model/ifname'], function (ip, mac, modelConfig, ifname) {
  'use strict';

  function duplexSpeedLabel(ifc) {
    var duplex = ifc.duplex === 'auto' ? 'Auto-duplex' : ifc.duplex.charAt(0).toUpperCase() + ifc.duplex.slice(1) + '-duplex';
    var speed = ifc.speed === 'auto' ? 'Auto Speed' : ifc.speed + 'Mb/s';
    return duplex + ', ' + speed;
  }

  function firstLine(name, derived) {
    if (derived.status === 'administratively down') return name + ' is administratively down, line protocol is ' + derived.protocol + ' (disabled)';
    if (derived.errdisabled) return name + ' is down, line protocol is down (err-disabled)';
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

  // 2960 addresses: Vlan1 is the base MAC, front-panel ports follow it (IOS-BEHAVIOR §14.5).
  function switchAddress(profile, name) {
    var order = modelConfig.listInterfaceNames(profile).filter(function (n) { return n !== 'Vlan1'; });
    var n = name === 'Vlan1' ? 0 : order.indexOf(name) + 1;
    var base = profile.baseMac.replace(/\./g, '');
    return mac.format(base.slice(0, 8) + (parseInt(base.slice(8), 16) + n).toString(16));
  }

  function switchDuplexSpeed(ifc) {
    var duplex = ifc.duplex === 'auto' ? 'Auto-duplex' : ifc.duplex.charAt(0).toUpperCase() + ifc.duplex.slice(1) + '-duplex';
    var speed = ifc.speed === 'auto' ? 'Auto-speed' : ifc.speed + 'Mb/s';
    return duplex + ', ' + speed;
  }

  // IOS-BEHAVIOR §14.5 (PT 2960 Fa/Gi). Counters stay zero until traffic exists. Down-port text is [V].
  function renderSwitchPort(ctx, name) {
    var ifc = ctx.config.interfaces[name];
    var derived = ctx.lab.iface(name);
    var typeDef = modelConfig.typeDefForName(name, ctx.profile);
    var address = switchAddress(ctx.profile, name);
    var cn = ctx.lab.counters(name);
    var gig = typeDef.speeds.indexOf(1000) !== -1;
    return [
      firstLine(name, derived),
      '  Hardware is ' + (gig ? 'Gigabit Ethernet' : 'Lance') + ', address is ' + address + ' (bia ' + address + ')',
      ' BW ' + (gig ? '1000000 Kbit, DLY 10' : '100000 Kbit, DLY 1000') + ' usec,',
      '     reliability 255/255, txload 1/255, rxload 1/255',
      '  Encapsulation ARPA, loopback not set',
      '  Keepalive set (10 sec)',
      '  ' + switchDuplexSpeed(ifc),
      '  input flow-control is off, output flow-control is off',
      '  ARP type: ARPA, ARP Timeout 04:00:00',
      '  Last input never, output never, output hang never',
      '  Last clearing of "show interface" counters never',
      '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0',
      '  Queueing strategy: fifo',
      '  Output queue :0/40 (size/max)',
      '  5 minute input rate 0 bits/sec, 0 packets/sec',
      '  5 minute output rate 0 bits/sec, 0 packets/sec',
      '     0 packets input, 0 bytes, 0 no buffer',
      '     Received 0 broadcasts, ' + cn.runts + ' runts, 0 giants, 0 throttles',
      '     ' + cn.inputErrors + ' input errors, ' + cn.crc + ' CRC, 0 frame, 0 overrun, 0 ignored, 0 abort',
      '     0 watchdog, 0 multicast, 0 pause input',
      '     0 input packets with dribble condition detected',
      '     0 packets output, 0 bytes, 0 underruns',
      '     0 output errors, ' + cn.collisions + ' collisions, 10 interface resets',
      '     0 babbles, ' + cn.lateCollision + ' late collision, 0 deferred',
      '     0 lost carrier, 0 no carrier',
      '     0 output buffer failures, 0 output buffers swapped out'
    ];
  }

  // Vlan1 on a 2960: header lines from IOS-BEHAVIOR §14.5; the rest follows real IOS 15.0 SVI output [V].
  function renderSwitchSvi(ctx, name) {
    var ifc = ctx.config.interfaces[name];
    var derived = ctx.lab.iface(name);
    var address = switchAddress(ctx.profile, name);
    var lines = [name + ' is ' + derived.status + ', line protocol is ' + derived.protocol,
      '  Hardware is CPU Interface, address is ' + address + ' (bia ' + address + ')'];
    if (ifc.ip) lines.push('  Internet address is ' + ifc.ip.address + '/' + ip.maskToPrefix(ifc.ip.mask));
    return lines.concat([
      '  MTU 1500 bytes, BW 100000 Kbit, DLY 1000 usec,',
      '     reliability 255/255, txload 1/255, rxload 1/255',
      '  Encapsulation ARPA, loopback not set',
      '  ARP type: ARPA, ARP Timeout 04:00:00',
      '  Last input never, output never, output hang never',
      '  Last clearing of "show interface" counters never',
      '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0',
      '  Queueing strategy: fifo',
      '  Output queue: 0/40 (size/max)',
      '  5 minute input rate 0 bits/sec, 0 packets/sec',
      '  5 minute output rate 0 bits/sec, 0 packets/sec',
      '     0 packets input, 0 bytes, 0 no buffer',
      '     Received 0 broadcasts (0 IP multicast)',
      '     0 runts, 0 giants, 0 throttles',
      '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored',
      '     0 packets output, 0 bytes, 0 underruns',
      '     0 output errors, 0 interface resets',
      '     0 output buffer failures, 0 output buffers swapped out'
    ]);
  }

  function renderPortChannel(ctx, name) {
    var derived = ctx.lab.iface(name);
    var group = ctx.lab.etherchannel().groups[modelConfig.groupOf(name)];
    var members = group ? group.bundled : [];
    var address = switchAddress(ctx.profile, members.length ? members[0] : 'Vlan1');
    var speed = group ? group.speed : 0;
    return [
      firstLine(name, derived),
      '  Hardware is EtherChannel, address is ' + address + ' (bia ' + address + ')',
      '  MTU 1500 bytes, BW ' + speed * 1000 + ' Kbit, DLY 10 usec,',
      '     reliability 255/255, txload 1/255, rxload 1/255',
      '  Encapsulation ARPA, loopback not set',
      '  Keepalive set (10 sec)',
      '  Full-duplex, ' + speed + 'Mb/s',
      '  input flow-control is off, output flow-control is off',
      '  Members in this channel: ' + members.map(function (m) { return ifname.short(m, ctx.profile); }).join(' '),
      '  ARP type: ARPA, ARP Timeout 04:00:00',
      '  Last input never, output never, output hang never',
      '  Last clearing of "show interface" counters never',
      '  Input queue: 0/75/0/0 (size/max/drops/flushes); Total output drops: 0',
      '  Queueing strategy: fifo',
      '  Output queue: 0/40 (size/max)',
      '  5 minute input rate 0 bits/sec, 0 packets/sec',
      '  5 minute output rate 0 bits/sec, 0 packets/sec',
      '     0 packets input, 0 bytes, 0 no buffer',
      '     Received 0 broadcasts (0 multicast)',
      '     0 runts, 0 giants, 0 throttles',
      '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored',
      '     0 input packets with dribble condition detected',
      '     0 packets output, 0 bytes, 0 underruns',
      '     0 output errors, 0 collisions, 0 interface resets',
      '     0 babbles, 0 late collision, 0 deferred',
      '     0 lost carrier, 0 no carrier',
      '     0 output buffer failures, 0 output buffers swapped out'
    ];
  }

  function renderInterface(ctx, name) {
    if (modelConfig.isPortChannel(name)) return renderPortChannel(ctx, name);
    if (ctx.profile.kind === 'switch') {
      return modelConfig.typeDefForName(name, ctx.profile).kind === 'l2' ? renderSwitchPort(ctx, name) : renderSwitchSvi(ctx, name);
    }
    var ifc = ctx.config.interfaces[name];
    var derived = ctx.lab.iface(name);
    var typeDef = modelConfig.typeDefForName(name, ctx.profile);
    var order = modelConfig.listInterfaceNames(ctx.profile);
    var address = mac.fromSeed(ctx.profile.macSeed, order.indexOf(modelConfig.parentOf(name)));
    var rate = bwDly(typeDef);
    var cn = ctx.lab.counters(name);

    var lines = [
      firstLine(name, derived),
      '  Hardware is CN Gigabit Ethernet, address is ' + address + ' (bia ' + address + ')'
    ];
    if (ifc.ip) lines.push('  Internet address is ' + ifc.ip.address + '/' + ip.maskToPrefix(ifc.ip.mask));
    lines.push('  MTU 1500 bytes, BW ' + (ifc.bandwidth || rate.bw) + ' Kbit, DLY ' + (ifc.delay ? ifc.delay * 10 : rate.dly) + ' usec,');
    lines.push('     reliability 255/255, txload 1/255, rxload 1/255');
    if (modelConfig.isSubinterface(name)) {
      var tag = ifc.encapsulation;
      lines.push(tag ? '  Encapsulation 802.1Q Virtual LAN, Vlan ID  ' + tag.vlan + '.' : '  Encapsulation ARPA, loopback not set');
      lines.push('  ARP type: ARPA, ARP Timeout 04:00:00, ');
      lines.push('  Last clearing of "show interface" counters never');
      return lines;
    }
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
    lines.push('     Received 0 broadcasts, ' + cn.runts + ' runts, 0 giants, 0 throttles');
    lines.push('     ' + cn.inputErrors + ' input errors, ' + cn.crc + ' CRC, 0 frame, 0 overrun, 0 ignored, 0 abort');
    lines.push('     0 watchdog, 0 multicast, 0 pause input');
    lines.push('     0 input packets with dribble condition detected');
    lines.push('     0 packets output, 0 bytes, 0 underruns');
    lines.push('     0 output errors, ' + cn.collisions + ' collisions, 1 interface resets');
    lines.push('     0 unknown protocol drops');
    lines.push('     0 babbles, ' + cn.lateCollision + ' late collision, 0 deferred');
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
      var names = ctx.args.if ? [ctx.args.if] : modelConfig.interfaceNames(ctx.profile, ctx.config);
      if (ctx.args.if && !ctx.config.interfaces[ctx.args.if]) { ctx.out.print("% Invalid input detected at '^' marker."); return; }
      var lines = [];
      names.forEach(function (name, i) {
        if (i > 0) lines.push('');
        renderInterface(ctx, name).forEach(function (l) { lines.push(l); });
      });
      ctx.out.lines(lines);
    }
  };
});
