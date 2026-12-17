// src/commands/show/dhcp.js — "show ip dhcp binding", "show ip dhcp pool". [P4-11]
CT.define('commands/show/dhcp', ['util/text', 'util/ip', 'util/time'], function (text, ip, time) {
  'use strict';

  var ROUTER = { deviceKinds: ['router'] };
  var BOTH = { deviceKinds: ['router', 'switch'] };
  var HELP = { show: 'Show running system information', ip: 'IP information', dhcp: 'Show items in the DHCP database', '<word:name>': 'Pool name' };

  // The identifier a router client sends: 00 + "cisco-<mac>-<port>" in hex, four digits to a group.
  function idLines(mac, port) {
    var dotted = mac.replace(/\./g, '').replace(/(.{4})(?=.)/g, '$1.');
    var str = 'cisco-' + dotted + '-' + port;
    var hex = '00';
    for (var i = 0; i < str.length; i++) hex += str.charCodeAt(i).toString(16);
    var groups = hex.match(/.{1,4}/g);
    var lines = [];
    for (var g = 0; g < groups.length; g += 4) lines.push(groups.slice(g, g + 4).join('.') + (g + 4 < groups.length ? '.' : ''));
    return lines;
  }

  function binding(ctx) {
    var rows = ctx.lab.dhcpBindings();
    if (!rows.length) return;
    var lines = ['Bindings from all pools not associated with VRF:', 'IP address          Client-ID/              Lease expiration        Type',
      '                    Hardware address/', '                    User name'];
    rows.forEach(function (b) {
      var id = idLines(b.mac, b.port);
      lines.push(text.padRight(b.ip, 20) + text.padRight(id[0], 24) + text.padRight(b.end === Infinity ? 'Infinite' : time.dhcpStamp(b.end), 24) + 'Automatic');
      id.slice(1).forEach(function (l) { lines.push('                    ' + l); });
    });
    ctx.out.lines(lines);
  }

  function pools(ctx) {
    var rows = ctx.lab.dhcpBindings();
    var lines = [];
    ctx.config.dhcp.pools.forEach(function (p) {
      if (ctx.args.name && ctx.args.name !== p.name) return;
      if (!p.network) { lines.push('Pool ' + p.name + ' :', ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0 ', ' Total addresses                : 0', ' Leased addresses               : 0', ' Pending event                  : none', ' 0 subnet is currently in the pool'); return; }
      var first = ip.parse(p.network) + 1;
      var last = ip.parse(ip.broadcast(p.network, p.mask)) - 1;
      var mine = rows.filter(function (b) { return b.pool === p.name; });
      var used = mine.map(function (b) { return ip.parse(b.ip); });
      var index = first;
      var skipped = function (v) { return used.indexOf(v) !== -1 || ctx.config.dhcp.excluded.some(function (x) { return v >= ip.parse(x.low) && v <= ip.parse(x.high); }); };
      while (index <= last && skipped(index)) index++;
      lines.push('Pool ' + p.name + ' :');
      lines.push(' Utilization mark (high/low)    : 100 / 0');
      lines.push(' Subnet size (first/next)       : 0 / 0 ');
      lines.push(' Total addresses                : ' + (last - first + 1));
      lines.push(' Leased addresses               : ' + mine.length);
      lines.push(' Pending event                  : none');
      lines.push(' 1 subnet is currently in the pool :');
      lines.push(' Current index        IP address range                    Leased addresses');
      lines.push(text.padRight(' ' + ip.format(Math.min(index, last)), 22) + text.padRight(text.padRight(ip.format(first), 17) + '- ' + ip.format(last), 36) + mine.length);
      lines.push('');
    });
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    ctx.out.lines(lines);
  }

  return [
    { id: 'show.ip.dhcp.binding', modes: ['user-exec', 'priv-exec'], altScope: { dhcp: BOTH, binding: ROUTER }, syntax: 'show ip dhcp binding', pipe: true,
      help: Object.assign({ binding: 'DHCP address bindings' }, HELP), run: binding },
    { id: 'show.ip.dhcp.pool', modes: ['user-exec', 'priv-exec'], altScope: { dhcp: BOTH, pool: ROUTER }, syntax: 'show ip dhcp pool [<word:name>]', pipe: true,
      help: Object.assign({ pool: 'DHCP pool information' }, HELP), run: pools }
  ];
});
