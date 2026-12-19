// src/commands/show/management.js — show ip ssh, show crypto key mypubkey rsa, show logging, show ntp, show snmp. [P4-12]
CT.define('commands/show/management', ['util/text', 'util/hash', 'util/time'], function (text, hash, time) {
  'use strict';

  var MODES = ['user-exec', 'priv-exec'];
  var SHOW = { show: 'Show running system information' };
  function help(extra) { var h = {}; Object.keys(SHOW).forEach(function (k) { h[k] = SHOW[k]; }); Object.keys(extra).forEach(function (k) { h[k] = extra[k]; }); return h; }

  function sshStatus(ctx) {
    var v = ctx.config.ip.sshVersion;
    var on = !!ctx.device.flash.rsa;
    var lines = [on ? 'SSH Enabled - version ' + (v === 2 ? '2.0' : '1.99') : 'SSH Disabled - version ' + (v === 2 ? '2.0' : '1.99')];
    if (!on) lines.push('%Please create RSA keys (of at least 768 bits size) to enable SSH v2.');
    lines.push('Authentication timeout: 120 secs; Authentication retries: 3');
    ctx.out.lines(lines);
  }

  function keyData(rsa) {
    var rnd = hash.mulberry32(hash.fnv1a32(rsa.name + rsa.bits));
    var bytes = Math.ceil(rsa.bits / 8) + 38;
    var words = [];
    for (var i = 0; i < Math.ceil(bytes / 4); i++) { var w = Math.floor(rnd() * 0x100000000).toString(16).toUpperCase(); while (w.length < 8) w = '0' + w; words.push(w); }
    words[0] = '30' + words[0].slice(2);
    var rows = [];
    for (var j = 0; j < words.length; j += 8) rows.push('  ' + words.slice(j, j + 8).join(' '));
    return rows;
  }

  function pubKey(ctx) {
    var rsa = ctx.device.flash.rsa;
    if (!rsa) { ctx.out.print('% No public keys found'); return; }
    ctx.out.lines(['% Key pair was generated at: ' + time.ptClock(rsa.at).replace(/^(\S+) (\S+) (\S+) (\S+) (\S+)$/, '$1 UTC $3 $4 $5').replace(/^\*/, ''),
      'Key name: ' + rsa.name, 'Key type: RSA KEYS', ' Storage Device: not specified', ' Usage: General Purpose Key', ' Key is not exportable.', ' Key Data:'].concat(keyData(rsa)));
  }

  function logging(ctx) {
    var l = ctx.config.logging;
    var log = ctx.device.runtime.syslog || { count: 0, lines: [] };
    function level(v) { return v === 'none' ? 'disabled' : 'level ' + (v || 'debugging'); }
    var out = ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '',
      'No Active Message Discriminator.', '', 'No Inactive Message Discriminator.', '',
      '    Console logging: ' + level(l.console) + ', ' + log.count + ' messages logged, xml disabled,', '                     filtering disabled',
      '    Monitor logging: ' + level(l.monitor) + ', 0 messages logged, xml disabled,', '                     filtering disabled',
      '    Buffer logging:  ' + (l.buffered === null ? 'disabled' : 'level debugging, ' + log.lines.length + ' messages logged, xml disabled,'), ];
    if (l.buffered !== null) out.push('                     filtering disabled');
    out.push('    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '',
      '    Trap logging: level ' + (l.trap || 'informational') + ', 0 message lines logged');
    l.hosts.forEach(function (h) {
      out.push('        Logging to ' + h + '  (udp port 514, audit disabled,', '              link up),', '              0 message lines logged,', '              0 message lines rate-limited,',
        '              0 message lines dropped-by-MD,', '              xml disabled, sequence number disabled', '              filtering disabled');
    });
    if (l.buffered !== null) { out.push('', 'Log Buffer (' + l.buffered + ' bytes):', ''); log.lines.forEach(function (x) { out.push(x); }); }
    ctx.out.lines(out);
  }

  function ntpStatus(ctx) {
    var s = ctx.lab.ntpStatus();
    var up = Math.floor(ctx.clock.now() / 10);
    var out = [s.synced ? 'Clock is synchronized, stratum ' + s.stratum + ', reference is ' + s.reference : 'Clock is unsynchronized, stratum 16, no reference clock',
      'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24', 'ntp uptime is ' + up + ' (1/100 of seconds), resolution is 4000'];
    out.push(s.synced ? 'reference time is DB5A1C20.00000000 (' + time.ptClock(ctx.clock.now()).replace(/^\S+ /, '').replace(/^(\S+) (\S+) (\S+) (\S+) (\S+)$/, '$1 $2 $3 $4 $5') + ')' : 'reference time is 00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)',
      'clock offset is 0.0000 msec, root delay is 0.00 msec', 'root dispersion is 0.00 msec, peer dispersion is 0.00 msec',
      s.synced ? "loopfilter state is 'CTRL' (Normal Controlled Loop), drift is 0.000000000 s/s" : "loopfilter state is 'FSET' (Drift set from file), drift is 0.000000000 s/s",
      'system poll interval is 64, last update was ' + (s.synced ? 12 : 0) + ' sec ago.');
    ctx.out.lines(out);
  }

  function ntpAssociations(ctx) {
    var s = ctx.lab.ntpStatus();
    var rows = s.assocs;
    if (s.master) rows = [{ addr: '127.127.1.1', stratum: s.stratum, ref: '.LOCL.', local: true }].concat(rows);
    if (!rows.length) { ctx.out.print('%NTP is not enabled.'); return; }
    var out = ['  address         ref clock       st   when   poll reach  delay  offset   disp'];
    rows.forEach(function (a) {
      var ok = a.local || a.stratum < 16;
      var mark = a.local ? '*~' : (ok && a.addr === s.best ? '*~' : (ok ? '+~' : ' ~'));
      out.push(text.padRight(mark + a.addr, 18) + text.padRight(ok ? (a.local ? '.LOCL.' : '127.127.1.1') : '.INIT.', 16) + text.padLeft(a.stratum, 2) + text.padLeft(ok ? 12 : '-', 7) + text.padLeft(64, 7) +
        text.padLeft(ok ? 1 : 0, 6) + text.padLeft(ok ? '1.000' : '0.000', 7) + text.padLeft(ok ? '0.500' : '0.000', 8) + text.padLeft(ok ? '1.000' : '15937', 7));
    });
    out.push(' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured');
    ctx.out.lines(out);
  }

  function snmpCommunity(ctx) {
    var list = ctx.config.snmp.communities;
    var out = [];
    list.forEach(function (c, i) {
      out.push('Community name: ' + c.name, 'Community Index: cisco' + i, 'Community SecurityName: ' + c.name, 'storage-type: nonvolatile \tactive', '');
    });
    ctx.out.lines(out);
  }

  function snmpSummary(ctx) {
    var s = ctx.config.snmp;
    if (!s.communities.length && !s.hosts.length) { ctx.out.print('%SNMP agent not enabled'); return; }
    ctx.out.lines(['Chassis: ' + (ctx.profile.serialNumber || 'FTX0000AAAA'), s.contact ? 'Contact: ' + s.contact : null, s.location ? 'Location: ' + s.location : null,
      '0 SNMP packets input', '    0 Bad SNMP version errors', '    0 Unknown community name', '    0 Illegal operation for community name supplied', '    0 Encoding errors',
      '0 SNMP packets output', '    0 Too big errors (Maximum packet size 1500)', '    0 No such name errors', '    0 Bad values errors', '    0 General errors'].filter(function (l) { return l !== null; }));
  }

  function spec(id, syntax, extraHelp, run) { return { id: id, modes: MODES, syntax: syntax, pipe: true, help: help(extraHelp), run: run }; }

  return [
    spec('show.ip.ssh', 'show ip ssh', { ip: 'IP information', ssh: 'Information on SSH' }, sshStatus),
    spec('show.crypto.key.mypubkey.rsa', 'show crypto key mypubkey rsa', { crypto: 'Show module', key: 'Show key information', mypubkey: 'Show public keys', rsa: 'Show RSA public keys' }, pubKey),
    spec('show.logging', 'show logging', { logging: 'Show the contents of logging buffers' }, logging),
    spec('show.ntp.status', 'show ntp status', { ntp: 'Network time protocol', status: 'NTP status' }, ntpStatus),
    spec('show.ntp.associations', 'show ntp associations', { ntp: 'Network time protocol', associations: 'NTP associations' }, ntpAssociations),
    spec('show.snmp', 'show snmp', { snmp: 'snmp statistics' }, snmpSummary),
    spec('show.snmp.community', 'show snmp community', { snmp: 'snmp statistics', community: 'Display SNMP community table' }, snmpCommunity),
    spec('show.snmp.location', 'show snmp location', { snmp: 'snmp statistics', location: 'Text for mib object sysLocation' }, function (ctx) { ctx.out.print(ctx.config.snmp.location || ''); }),
    spec('show.snmp.contact', 'show snmp contact', { snmp: 'snmp statistics', contact: 'Text for mib Object sysContact' }, function (ctx) { ctx.out.print(ctx.config.snmp.contact || ''); })
  ];
});