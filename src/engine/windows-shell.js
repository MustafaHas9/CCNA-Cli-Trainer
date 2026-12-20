// src/engine/windows-shell.js — the Command Prompt a lab PC shows instead of IOS: ping, tracert, ipconfig, arp. [P1-08]
CT.define('engine/windows-shell', ['util/ip', 'util/hash'], function (ip, hash) {
  'use strict';

  var PROMPT = 'C:\\>';
  var BANNER = 'Command Prompt on {host}. Type "help" for the list of commands.\n\n';
  var COUNT = 4;
  var PACE_MS = 600;     // gap between replies, so they arrive one at a time
  var TIMEOUT_MS = 2000; // how long a lost echo is waited for
  var HELP = [
    'ping <address> [-n count] [-t]   Test reachability (-t runs until Ctrl+C)',
    'tracert <address>                Show each router on the path',
    'ipconfig [/all]                  Show the IP configuration',
    'ipconfig /renew | /release       Ask for, or give up, a DHCP address',
    'arp -a                           Show the ARP cache',
    'cls                              Clear the window'
  ];

  function pcPort(device) {
    var ifaces = device.running.interfaces;
    var used = Object.keys(ifaces).filter(function (n) { return ifaces[n].ip || (ifaces[n].dhcp && ifaces[n].dhcp.client); });
    return used[0] || 'GigabitEthernet0/0';
  }

  function address(device) {
    var cfg = device.running.interfaces[pcPort(device)];
    return cfg.ip ? { ip: cfg.ip.address, mask: cfg.ip.mask, dhcp: cfg.ip.method === 'DHCP' } : null;
  }

  function gateway(env) {
    var routes = env.lab.routeTable ? env.lab.routeTable() : [];
    var def = routes.filter(function (r) { return r.network === '0.0.0.0' && r.nextHop; })[0];
    return def ? def.nextHop : '';
  }

  function winMac(mac) {
    var hex = mac.replace(/[^0-9a-f]/gi, '').toLowerCase();
    return hex.match(/../g).join('-');
  }

  function field(label, value) {
    var dots = label;
    while (dots.length < 36) dots += dots.length % 2 ? ' ' : '.';
    return '   ' + dots + ': ' + value;
  }

  function ipconfig(env, all) {
    var device = env.device;
    var port = pcPort(device);
    var st = env.lab.iface(port);
    var up = !!st && st.protocol === 'up';
    var a = address(device);
    var lease = (device.runtime.dhcpLease || {})[port];
    var lines = ['', 'Windows IP Configuration', ''];
    if (all) lines.push(field('Host Name', device.running.hostname), '');
    lines.push('Ethernet adapter Ethernet0:', '');
    if (!up) { lines.push(field('Media State', 'Media disconnected'), ''); return lines; }
    lines.push(field('Connection-specific DNS Suffix', lease && lease.domain || ''));
    if (all) {
      lines.push(field('Physical Address', winMac(env.macOf(port)).toUpperCase()));
      lines.push(field('DHCP Enabled', a && a.dhcp ? 'Yes' : 'No'));
    }
    var asking = device.running.interfaces[port].dhcp && device.running.interfaces[port].dhcp.client;
    lines.push(field(a ? 'IPv4 Address' : 'Autoconfiguration IPv4 Address', a ? a.ip : (asking ? '169.254.10.' + (hash.fnv1a32(device.running.hostname) % 254 + 1) : '')));
    lines.push(field('Subnet Mask', a ? a.mask : (asking ? '255.255.0.0' : '')));
    lines.push(field('Default Gateway', lease && lease.router || gateway(env)));
    if (all && lease && lease.dns.length) lines.push(field('DNS Servers', lease.dns.join(', ')));
    lines.push('');
    return lines;
  }

  // What one echo gets back: { kind: 'reply'|'timeout'|'unreachable'|'failure', from, ms, ttl }.
  function probe(env, target, plan, i) {
    var own = address(env.device);
    if (!own) return { kind: 'failure' };
    var local = ip.network(own.ip, own.mask) === ip.network(target, own.mask);
    if (target === own.ip) return { kind: 'reply', from: target, ms: 0, ttl: 128 };
    if (!local && !gateway(env)) return { kind: 'failure' };
    if (plan.reachable) {
      var routers = Math.max(0, plan.hops.length - 1);
      // Across a router the first echo is often lost while ARP resolves further along the path.
      if (i === 0 && plan.arpNeeded && routers) return { kind: 'timeout' };
      var jitter = Math.floor(hash.mulberry32(hash.fnv1a32(target + ':' + i))() * (routers + 2));
      return { kind: 'reply', from: target, ms: routers + jitter + (i === 0 && plan.arpNeeded ? 2 : 0), ttl: (env.isHost(plan.target.device) ? 128 : 255) - routers };
    }
    if (plan.unreachable) return { kind: 'unreachable', from: plan.replyFrom };
    // Nobody answered ARP on this subnet: Windows reports it from its own address.
    if (local && !plan.hops.length) return { kind: 'unreachable', from: own.ip };
    return { kind: 'timeout' };
  }

  function replyLine(target, p) {
    if (p.kind === 'reply') return 'Reply from ' + target + ': bytes=32 ' + (p.ms < 1 ? 'time<1ms' : 'time=' + p.ms + 'ms') + ' TTL=' + p.ttl;
    if (p.kind === 'unreachable') return 'Reply from ' + p.from + ': Destination host unreachable.';
    if (p.kind === 'failure') return 'PING: transmit failed. General failure.';
    return 'Request timed out.';
  }

  function statistics(target, tally) {
    var lost = tally.sent - tally.received;
    var lines = ['', 'Ping statistics for ' + target + ':',
      '    Packets: Sent = ' + tally.sent + ', Received = ' + tally.received + ', Lost = ' + lost + ' (' + (tally.sent ? Math.round(lost * 100 / tally.sent) : 0) + '% loss),'];
    if (tally.times.length) {
      var sum = tally.times.reduce(function (a, b) { return a + b; }, 0);
      lines.push('Approximate round trip times in milli-seconds:',
        '    Minimum = ' + Math.min.apply(null, tally.times) + 'ms, Maximum = ' + Math.max.apply(null, tally.times) + 'ms, Average = ' + Math.round(sum / tally.times.length) + 'ms');
    }
    return lines.concat('');
  }

  function* ping(env, target, count) {
    env.print('');
    env.print('Pinging ' + target + ' with 32 bytes of data:');
    var tally = { sent: 0, received: 0, times: [] };
    try {
      for (var i = 0; i < count; i++) {
        // Planned afresh each time, so a continuous ping shows the path coming back once it is fixed.
        var plan = env.lab.planPing(target, null);
        var p = probe(env, target, plan, i);
        yield { kind: 'sleep', ms: p.kind === 'timeout' ? TIMEOUT_MS : PACE_MS + (p.ms || 0) };
        env.print(replyLine(target, p));
        tally.sent++;
        // Windows counts an "unreachable" message as a packet received.
        if (p.kind === 'reply' || p.kind === 'unreachable') tally.received++;
        if (p.kind === 'reply') tally.times.push(p.ms);
        if (p.kind !== 'failure') env.lab.commitPing(plan, 1);
        if (p.kind === 'reply' || p.kind === 'unreachable') env.lab.recordAclHits(plan);
      }
    } catch (e) {
      if (e.name !== 'Interrupt') throw e;
      statistics(target, tally).forEach(env.print);
      env.print('Control-C');
      env.print('^C');
      return;
    }
    statistics(target, tally).forEach(env.print);
  }

  function* tracert(env, target) {
    env.print('');
    env.print('Tracing route to ' + target + ' over a maximum of 30 hops');
    env.print('');
    try {
      var path = env.lab.traceRoute(target);
      var hops = path.hops.length ? path.hops : [{ ip: null }];
      var rows = path.done ? hops : hops.concat([{ ip: null }, { ip: null }]);
      for (var i = 0; i < rows.length; i++) {
        var h = rows[i];
        yield { kind: 'sleep', ms: h.ip ? PACE_MS : TIMEOUT_MS };
        var n = (i < 9 ? '  ' : ' ') + (i + 1);
        env.print(h.ip ? n + '    ' + (i + 1) + ' ms    ' + (i + 1) + ' ms    ' + (i + 1) + ' ms  ' + h.ip : n + '     *        *        *     Request timed out.');
      }
    } catch (e) {
      if (e.name !== 'Interrupt') throw e;
      env.print('^C');
      return;
    }
    env.print('');
    env.print('Trace complete.');
    env.print('');
  }

  function arp(env) {
    var a = address(env.device);
    var rows = env.lab.arpTable().filter(function (r) { return r.age !== '-'; });
    if (!a || !rows.length) return ['No ARP Entries Found.'];
    function pad(s, n) { while (s.length < n) s += ' '; return s; }
    return ['', 'Interface: ' + a.ip + ' --- 0x4', '  Internet Address      Physical Address      Type']
      .concat(rows.map(function (r) { return '  ' + pad(r.ip, 22) + pad(winMac(r.mac), 22) + 'dynamic'; }), '');
  }

  function* dhcp(env, renew) {
    var port = pcPort(env.device);
    var cfg = env.device.running.interfaces[port];
    if (!cfg.dhcp) cfg.dhcp = {};
    if (!renew) {
      if (!cfg.dhcp.client) { env.print('The operation failed as no adapter is in the state permissible for this operation.'); return; }
      cfg.dhcp.client = false;
      cfg.ip = null;
      env.changed();
      ipconfig(env, false).forEach(env.print);
      return;
    }
    cfg.dhcp.client = true;
    cfg.shutdown = false;
    cfg.ip = null;
    env.changed();
    try {
      for (var i = 0; i < 8 && !address(env.device); i++) yield { kind: 'sleep', ms: 750 };
    } catch (e) {
      if (e.name !== 'Interrupt') throw e;
      env.print('^C');
      return;
    }
    if (!address(env.device)) env.print('An error occurred while renewing interface Ethernet0 : unable to contact your DHCP server.');
    ipconfig(env, false).forEach(env.print);
  }

  // The command for one typed line. -> { run (handler), logAs (the IOS command it counts as, for lab checks) }
  function resolve(line) {
    var words = line.trim().split(/\s+/);
    var name = words[0].toLowerCase();
    var args = words.slice(1);
    function say(lines) { return { run: function (env) { lines.forEach(env.print); } }; }

    if (name === 'help' || name === '?') return say(HELP.concat(''));
    if (name === 'ping' || name === 'tracert') {
      var count = COUNT;
      var target = null;
      for (var i = 0; i < args.length; i++) {
        if (args[i] === '-t') count = 1000;
        else if (args[i] === '-n' && /^\d+$/.test(args[i + 1] || '')) count = Math.min(1000, +args[++i]);
        else target = args[i];
      }
      if (!target) return say(['Usage: ' + name + ' <address>', '']);
      if (ip.parse(target) === null) return say([(name === 'ping' ? 'Ping request could not find host ' + target : 'Unable to resolve target system name ' + target) + '.', '']);
      if (name === 'ping') return { logAs: 'exec.ping', run: function (env) { return ping(env, target, count); }, generator: true };
      return { logAs: 'exec.traceroute', run: function (env) { return tracert(env, target); }, generator: true };
    }
    if (name === 'ipconfig') {
      var flag = (args[0] || '').toLowerCase();
      if (flag === '/renew' || flag === '/release') return { run: function (env) { return dhcp(env, flag === '/renew'); }, generator: true };
      if (flag && flag !== '/all') return say(['Error: unrecognized or incomplete command line.', '']);
      return { run: function (env) { ipconfig(env, flag === '/all').forEach(env.print); } };
    }
    if (name === 'arp') {
      if (args[0] !== '-a') return say(['Usage: arp -a', '']);
      return { logAs: 'show.arp', run: function (env) { arp(env).forEach(env.print); } };
    }
    if (name === 'cls') return { run: function (env) { env.clear(); } };
    return say(["'" + words[0] + "' is not recognized as an internal or external command,", 'operable program or batch file.', '']);
  }

  return { PROMPT: PROMPT, BANNER: BANNER, resolve: resolve };
});
